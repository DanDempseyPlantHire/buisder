-- Deas Jobs v25.36: promoted listings are a subset of active job slots.
-- Run after v25.25. Existing subscriptions, billing prices, postings and history are retained.
-- Idempotent. Does not close existing listings even where new caps are lower.
-- active_job_limit = TOTAL active listings (regular + promoted).
-- featured_job_limit = maximum promoted listings WITHIN that total.

UPDATE commercial_plans
SET active_job_limit=1, featured_job_limit=0,
    description='1 active job total; no promoted jobs', updated_at=CURRENT_TIMESTAMP
WHERE code='free';
UPDATE commercial_plans
SET active_job_limit=1, featured_job_limit=1,
    description='1 active job total; up to 1 promoted', updated_at=CURRENT_TIMESTAMP
WHERE code='silver';
UPDATE commercial_plans
SET active_job_limit=2, featured_job_limit=1,
    description='2 active jobs total; up to 1 promoted', updated_at=CURRENT_TIMESTAMP
WHERE code='gold';
UPDATE commercial_plans
SET active_job_limit=3, featured_job_limit=2,
    description='3 active jobs total; up to 2 promoted', updated_at=CURRENT_TIMESTAMP
WHERE code='platinum';
UPDATE commercial_plans
SET active_job_limit=5, featured_job_limit=4,
    description='5 active jobs total; up to 4 promoted', updated_at=CURRENT_TIMESTAMP
WHERE code='diamond';
UPDATE commercial_plans
SET active_job_limit=-1, featured_job_limit=-1,
    description='Unlimited active and promoted jobs', updated_at=CURRENT_TIMESTAMP
WHERE code='ultra';
