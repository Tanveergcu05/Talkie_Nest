-- A password change raises this number, which ends every older login.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_users_verified_phone ON users (verification_phone)
  WHERE verification_phone_verified_at IS NOT NULL;

-- ID card pictures and selfies are only needed until an admin has decided.
UPDATE users
SET verification_id_card = NULL, verification_id_card_back = NULL, verification_selfie = NULL
WHERE is_verified OR verification_status IN ('approved', 'rejected');

-- Someone who was never in a chat with you has to ask first.
CREATE TABLE IF NOT EXISTS chat_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at TIMESTAMPTZ,
  UNIQUE (from_user_id, to_user_id)
);
CREATE INDEX IF NOT EXISTS idx_chat_requests_inbox ON chat_requests (to_user_id, created_at DESC)
  WHERE status = 'pending';

-- One row per ad that Google confirmed, so a repeated callback never pays twice.
CREATE TABLE IF NOT EXISTS ad_reward_receipts (
  transaction_id VARCHAR(128) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Encrypted copy of the last messages, because a timed chat is erased when it ends.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS evidence TEXT;
