-- Photos, videos and voice notes are files on disk. Messages and profiles hold only "/media/<name>".
CREATE TABLE IF NOT EXISTS media_files (
  name VARCHAR(80) PRIMARY KEY,
  owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
  content_type VARCHAR(40) NOT NULL,
  bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- When the file may be removed. Null while a message or profile uses it.
  delete_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_media_files_delete ON media_files (delete_at) WHERE delete_at IS NOT NULL;

-- Triggers, so that no way of removing a message can leave its picture behind
-- (ended chats, deleted accounts, "delete for everyone", opened view-once photos).
CREATE OR REPLACE FUNCTION release_media(ref TEXT) RETURNS VOID AS $$
  UPDATE media_files SET delete_at = NOW() WHERE ref LIKE '/media/%' AND name = substr(ref, 8);
$$ LANGUAGE sql;

CREATE OR REPLACE FUNCTION release_message_media() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.body IS DISTINCT FROM OLD.body THEN
    PERFORM release_media(OLD.body);
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION release_avatar_media() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.avatar_uri IS DISTINCT FROM OLD.avatar_uri THEN
    PERFORM release_media(OLD.avatar_uri);
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS messages_release_media ON messages;
CREATE TRIGGER messages_release_media AFTER DELETE OR UPDATE OF body ON messages
  FOR EACH ROW WHEN (OLD.body LIKE '/media/%') EXECUTE FUNCTION release_message_media();
DROP TRIGGER IF EXISTS users_release_media ON users;
CREATE TRIGGER users_release_media AFTER DELETE OR UPDATE OF avatar_uri ON users
  FOR EACH ROW WHEN (OLD.avatar_uri LIKE '/media/%') EXECUTE FUNCTION release_avatar_media();
