-- "Ali" and "ali" are the same Talkie ID. Old duplicates, if any, stay: the app still refuses new ones.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM users GROUP BY UPPER(user_id) HAVING COUNT(*) > 1) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_user_id_upper ON users (UPPER(user_id));
  END IF;
END $$;
