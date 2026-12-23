-- The phone's own id of a message. A phone that never heard back sends the message again: it is stored once.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS client_temp_id VARCHAR(80);
CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_client_temp_id
  ON messages (chat_id, sender_id, client_temp_id) WHERE client_temp_id IS NOT NULL;
