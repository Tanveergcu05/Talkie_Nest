-- Invite Friends: everybody has one code, and a friend counts after verifying a phone number.
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(12);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users (referral_code);

CREATE TABLE IF NOT EXISTS referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inviter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- Empty once the friend deleted the account. The invite still counts.
  friend_id UUID UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'rewarded', 'not_counted')),
  coins INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_referrals_inviter ON referrals (inviter_id, created_at DESC);

-- One-way codes of phone numbers that already earned a reward. Not linked to any account, so a
-- deleted account cannot come back with the same number and be paid again.
CREATE TABLE IF NOT EXISTS referral_phones (
  phone_hash CHAR(64) PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
