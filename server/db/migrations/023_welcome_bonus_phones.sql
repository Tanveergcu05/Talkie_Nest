-- One-way codes of phone numbers that already got the welcome bonus. Not linked to any account,
-- so a second or a new account with the same number is not paid again.
CREATE TABLE IF NOT EXISTS welcome_bonus_phones (
  phone_hash CHAR(64) PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
