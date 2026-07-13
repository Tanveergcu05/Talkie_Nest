-- Consistent coin default (new users start at 0; welcome bonus claimed separately)
ALTER TABLE users ALTER COLUMN coins_balance SET DEFAULT 0;

-- Welcome bonus unlock/claim state (mirrors in-memory store)
ALTER TABLE users ADD COLUMN IF NOT EXISTS welcome_bonus_unlocked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS welcome_bonus_claimed BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill claimed flag for users who already received welcome coins via transactions
UPDATE users u
SET welcome_bonus_claimed = TRUE
WHERE welcome_bonus_claimed = FALSE
  AND EXISTS (
    SELECT 1 FROM coin_transactions ct
    WHERE ct.user_id = u.id AND ct.type = 'welcome'
  );

-- Purchase receipts for future in-app purchase verification (IAP)
CREATE TABLE IF NOT EXISTS purchase_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform VARCHAR(16) NOT NULL CHECK (platform IN ('ios', 'android')),
  product_id VARCHAR(128) NOT NULL,
  transaction_id VARCHAR(256) NOT NULL,
  receipt_data TEXT,
  coins_granted INTEGER NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'verified'
    CHECK (status IN ('pending', 'verified', 'refunded', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (platform, transaction_id)
);

CREATE INDEX IF NOT EXISTS idx_purchase_receipts_user_id ON purchase_receipts(user_id);
