-- Timed account restrictions (e.g. 24h ban due to reports).
-- When flagged_until is in the past, restriction should be cleared automatically.
ALTER TABLE users ADD COLUMN IF NOT EXISTS flagged_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_users_flagged_until
  ON users (flagged_until)
  WHERE flagged_until IS NOT NULL;
