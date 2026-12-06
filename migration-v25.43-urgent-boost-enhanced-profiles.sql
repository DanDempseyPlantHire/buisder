-- Deas Jobs v25.43: run once after backing up Production D1.
-- Paid boost confirmations never depend on the browser alone.
CREATE TABLE IF NOT EXISTS urgent_boost_orders (
  stripe_session_id TEXT PRIMARY KEY,
  employer_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_urgent_boost_orders_employer ON urgent_boost_orders(employer_id,job_id,status);
CREATE TABLE IF NOT EXISTS job_urgent_boosts (
  job_id TEXT PRIMARY KEY,
  employer_id TEXT NOT NULL,
  stripe_session_id TEXT NOT NULL UNIQUE,
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ends_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_job_urgent_boosts_expiry ON job_urgent_boosts(ends_at);
-- D1 SQLite has no ADD COLUMN IF NOT EXISTS. These two ALTERs run once only.
ALTER TABLE employer_profiles ADD COLUMN enhanced_tagline TEXT NOT NULL DEFAULT '';
ALTER TABLE employer_profiles ADD COLUMN enhanced_benefits TEXT NOT NULL DEFAULT '';
