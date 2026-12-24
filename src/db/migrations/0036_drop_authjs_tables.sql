-- deploy-safe: contract of #790, stop step #796 deployed; no live code reads these
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS "account";--> statement-breakpoint
-- deploy-safe: contract of #790, stop step #796 deployed; no live code reads these
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS "session";--> statement-breakpoint
-- deploy-safe: contract of #790, stop step #796 deployed; no live code reads these
-- squawk-ignore ban-drop-table
DROP TABLE IF EXISTS "verificationToken";--> statement-breakpoint
-- deploy-safe: contract of #790, stop step #796 deployed; Better Auth reads "isEmailVerified"
-- squawk-ignore ban-drop-column
ALTER TABLE "user" DROP COLUMN IF EXISTS "emailVerified";
