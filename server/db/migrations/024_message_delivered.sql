-- When the other person's phone got the message (two ticks). read_at stays the time it was read (blue ticks).
ALTER TABLE messages ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_messages_not_delivered
  ON messages (chat_id) WHERE delivered_at IS NULL AND read_at IS NULL;
