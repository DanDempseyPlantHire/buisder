import { json, err, newId, requireUser } from "../../_lib/db.js";
import { recordAnalyticsEvent } from "../../_lib/analytics.js";
import { assessJobRisk } from "../../_lib/risk.js";
import { checkJobSlot } from "../../_lib/commercial.js";

export async function onRequestPost(context) {
  const { request, env } = context;
  const { user, error } = await requireUser(context, "employer");
  if (error) return error;

  const body = await request.json().catch(() => null);
  if (!body) return err("Invalid request body");
  const {
    title, location, pay, hours, experience, startDate, description, tags,
    employmentType, minAge, payMin, scheduleTags, latitude, longitude
  } = body;
  if (!title) return err("Job title is required");
  const promoted = body.promoted === true;
  const slot = await checkJobSlot(env,user.id,{promoted});
  if(!slot.allowed) return err(`Your ${slot.snapshot.account.planName} plan allows ${slot.totalCap<0?'unlimited':slot.totalCap} active job${slot.totalCap===1?'':'s'} in total, including up to ${slot.promotedCap<0?'unlimited':slot.promotedCap} promoted. Close or pause a job, or change plan.`,403);

  const profile = await env.DB.prepare(
    "SELECT company_name FROM employer_profiles WHERE user_id = ?"
  ).bind(user.id).first();

  const company = (profile && profile.company_name) || user.name || "Employer";

  const id = newId();
  await env.DB.prepare(
    `INSERT INTO jobs
      (id, employer_id, title, company, location, pay, hours, experience, start_date, description, tags,
       employment_type, min_age, pay_min, schedule_tags, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, user.id, title, company, location || "", pay || "", hours || "",
    experience || "", startDate || "", description || "", JSON.stringify(tags || []),
    employmentType || "Part-time",
    Number.isFinite(Number(minAge)) ? Number(minAge) : 16,
    payMin === "" || payMin === null || payMin === undefined ? null : Number(payMin),
    JSON.stringify(scheduleTags || []),
    latitude === "" || latitude === null || latitude === undefined ? null : Number(latitude),
    longitude === "" || longitude === null || longitude === undefined ? null : Number(longitude)
  ).run();

  if(promoted){
    try{
      await env.DB.prepare(`INSERT INTO job_promotions (job_id,employer_id,source) VALUES (?,?,'plan')`).bind(id,user.id).run();
    }catch(e){
      await env.DB.prepare('DELETE FROM jobs WHERE id=? AND employer_id=?').bind(id,user.id).run();
      return err('Could not promote the job; posting was not saved',500);
    }
  }
    await recordAnalyticsEvent(env, {
    userId: user.id,
    userRole: "employer",
    eventType: "job_posted",
    jobId: id,
    eventKey: `job_posted:${id}`,
    metadata: { employmentType: employmentType || "Part-time", minAge: Number(minAge) || 16 }
  });
  await assessJobRisk(env, user.id, id);

  return json({ id }, { status: 201 });
}
