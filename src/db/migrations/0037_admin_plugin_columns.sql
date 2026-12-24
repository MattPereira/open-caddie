ALTER TABLE "auth_session" ADD COLUMN "impersonatedBy" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banReason" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banExpires" timestamp;--> statement-breakpoint
UPDATE "user"
SET "role" = CASE WHEN "isPlatformAdmin" THEN 'admin' ELSE 'user' END
WHERE "role" IS DISTINCT FROM CASE WHEN "isPlatformAdmin" THEN 'admin' ELSE 'user' END;
