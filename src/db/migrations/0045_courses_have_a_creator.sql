ALTER TABLE "course_scorecard_imports" DROP CONSTRAINT "course_scorecard_imports_created_by_player_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "course_scorecard_imports" DROP CONSTRAINT "course_scorecard_imports_last_edited_by_player_id_user_id_fk";
--> statement-breakpoint
-- deploy-safe: live code never reads these columns outside an import's audit, and always writes them
-- squawk-ignore ban-drop-not-null
ALTER TABLE "course_scorecard_imports" ALTER COLUMN "created_by_player_id" DROP NOT NULL;--> statement-breakpoint
-- deploy-safe: live code never reads these columns outside an import's audit, and always writes them
-- squawk-ignore ban-drop-not-null
ALTER TABLE "course_scorecard_imports" ALTER COLUMN "last_edited_by_player_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD COLUMN "created_by_player_id" text;--> statement-breakpoint
ALTER TABLE "course_scorecard_imports" ADD CONSTRAINT "course_scorecard_imports_created_by_player_id_user_id_fk" FOREIGN KEY ("created_by_player_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_scorecard_imports" ADD CONSTRAINT "course_scorecard_imports_last_edited_by_player_id_user_id_fk" FOREIGN KEY ("last_edited_by_player_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_player_id_user_id_fk" FOREIGN KEY ("created_by_player_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;