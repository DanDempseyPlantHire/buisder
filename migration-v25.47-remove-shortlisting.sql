-- Deas Jobs v25.47: retire shortlisting as an application stage.
-- Back up production D1 before running. Historical status events are retained for audit.
UPDATE applications
SET status = 'applied', shortlisted_at = NULL, updated_at = datetime('now')
WHERE status = 'shortlisted';
