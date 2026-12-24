-- deploy-safe: contract of #806, stop step #809 deployed; no live code lists this column
-- squawk-ignore ban-drop-column
ALTER TABLE "user" DROP COLUMN IF EXISTS "isPlatformAdmin";
