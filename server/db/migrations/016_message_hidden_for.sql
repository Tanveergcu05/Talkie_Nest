-- Per-user "delete for me" without a single deleted_for flag that others can abuse.
ALTER TABLE messages
  ADD COLUMN IF NOT EXISTS hidden_for_user_ids TEXT[] NOT NULL DEFAULT '{}';
