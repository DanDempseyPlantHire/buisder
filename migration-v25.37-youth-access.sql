-- Deas Jobs v25.37 — Youth access and experience-free job matching
-- Run once on Production D1 after a backup. Safe to rerun.
-- Older employer-selected age/experience fields are normalised so existing listings use the new policy.
UPDATE jobs
SET min_age=16,
    experience='None'
WHERE COALESCE(min_age,16)<>16
   OR COALESCE(experience,'None')<>'None';
