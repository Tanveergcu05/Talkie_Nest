ALTER TABLE users ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20);
ALTER TABLE users ALTER COLUMN verification_id_card TYPE TEXT;

UPDATE users
SET verification_status = CASE
  WHEN is_verified = TRUE AND (verification_phone IS NOT NULL OR verification_selfie IS NOT NULL) THEN 'approved'
  WHEN verification_phone IS NOT NULL OR verification_selfie IS NOT NULL THEN 'pending'
  ELSE NULL
END
WHERE verification_status IS NULL;
