-- Rows written before every write normalised the email: sign-in looks for the
-- trimmed, lowercased form, so it can't find them. Idempotent.
UPDATE "user"
SET "email" = lower(btrim("email"))
WHERE "email" <> lower(btrim("email"));
