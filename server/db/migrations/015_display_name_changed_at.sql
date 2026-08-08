-- Track when display name was last changed (60-day cooldown between renames).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS display_name_changed_at TIMESTAMPTZ DEFAULT NOW();

-- Existing accounts: treat signup time as last rename so cooldown is consistent.
UPDATE users
SET display_name_changed_at = COALESCE(created_at, NOW())
WHERE display_name_changed_at IS NULL;
