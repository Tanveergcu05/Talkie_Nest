-- Reply-to-message, block list, and daily rewards
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to JSONB;

CREATE TABLE IF NOT EXISTS blocked_users (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, blocked_user_id)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_daily_claim DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_streak INT NOT NULL DEFAULT 0;
