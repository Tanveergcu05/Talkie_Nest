-- A reviewed report stays in the database, so earlier decisions about a person can be looked up.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolution VARCHAR(16)
  CHECK (resolution IN ('dismissed', 'banned'));
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_reports_open ON reports (created_at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_reports_reported_user ON reports (reported_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_transactions_purchases ON coin_transactions (created_at DESC)
  WHERE type = 'purchase';
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users (created_at DESC);
