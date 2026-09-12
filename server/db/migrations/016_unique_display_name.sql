-- Prevent display-name account lockout (login picks one row by name).
-- Keep the oldest account; suffix later collisions so UNIQUE can apply.

WITH ranked AS (
  SELECT id,
         display_name,
         ROW_NUMBER() OVER (
           PARTITION BY display_name
           ORDER BY created_at ASC NULLS LAST, id ASC
         ) AS rn
  FROM users
)
UPDATE users u
SET display_name = LEFT(u.display_name, 80) || ' ·' || SUBSTRING(REPLACE(u.id::text, '-', ''), 1, 8)
FROM ranked r
WHERE u.id = r.id
  AND r.rn > 1;

DROP INDEX IF EXISTS idx_users_display_name;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_display_name_unique ON users (display_name);
