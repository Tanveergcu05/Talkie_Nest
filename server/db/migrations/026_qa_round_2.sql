-- "Delete for me" for either person of a chat. Before, only the receiver's choice was kept.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS hidden_for UUID[] NOT NULL DEFAULT '{}';

-- A new account may correct its display name once, before the 60-day rule starts.
ALTER TABLE users ALTER COLUMN display_name_changed_at DROP DEFAULT;
