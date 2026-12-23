-- How many times a timed chat was extended (the app allows two).
ALTER TABLE chats ADD COLUMN IF NOT EXISTS extension_count INT NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_chats_open_expiry ON chats (expires_at) WHERE is_locked = false;
