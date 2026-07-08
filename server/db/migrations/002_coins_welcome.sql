ALTER TABLE users ALTER COLUMN coins_balance SET DEFAULT 1000;

CREATE TABLE IF NOT EXISTS coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  type VARCHAR(32) NOT NULL CHECK (type IN ('welcome', 'purchase', 'spend', 'bonus')),
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_transactions_user_id ON coin_transactions(user_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS has_purchased_coins BOOLEAN DEFAULT FALSE;
