// Server-side only. Activated after Stripe confirms a paid Checkout Session.
export async function activateUrgentBoost(env, session) {
  if (session?.mode !== 'payment' || session?.payment_status !== 'paid' || session?.status !== 'complete') return false;
  if (session?.metadata?.deas_product !== 'urgent_boost') return false;
  const employerId = session.metadata.employer_id;
  const jobId = session.metadata.job_id;
  if (!employerId || !jobId || !session.id) return false;
  const order = await env.DB.prepare(`SELECT status FROM urgent_boost_orders
    WHERE stripe_session_id=? AND employer_id=? AND job_id=?`)
    .bind(session.id, employerId, jobId).first();
  if (!order) throw new Error('Unrecognised urgent-boost Checkout Session');
  if (order.status === 'paid') return true;
  const job = await env.DB.prepare(`SELECT id FROM jobs WHERE id=? AND employer_id=? AND status='active'`)
    .bind(jobId, employerId).first();
  if (!job) {
    // Do not rank paused/closed jobs. Payment is recorded for manual refund review.
    await env.DB.prepare(`UPDATE urgent_boost_orders SET status='requires_review',completed_at=CURRENT_TIMESTAMP
      WHERE stripe_session_id=? AND status='pending'`).bind(session.id).run();
    return false;
  }
  // 7 days starting on paid activation, not checkout initiation.
  await env.DB.prepare(`INSERT INTO job_urgent_boosts(job_id,employer_id,stripe_session_id,started_at,ends_at)
    VALUES (?,?,?,CURRENT_TIMESTAMP,datetime('now','+7 days'))
    ON CONFLICT(job_id) DO UPDATE SET
    employer_id=excluded.employer_id,stripe_session_id=excluded.stripe_session_id,
    started_at=excluded.started_at,ends_at=excluded.ends_at`)
    .bind(jobId, employerId, session.id).run();
  await env.DB.prepare(`UPDATE urgent_boost_orders SET status='paid',completed_at=CURRENT_TIMESTAMP
    WHERE stripe_session_id=? AND status='pending'`).bind(session.id).run();
  return true;
}
