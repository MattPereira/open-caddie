-- deploy-safe: expand of #337; a view keeps the old name, so live code reads and writes through it
-- squawk-ignore-file renaming-table, renaming-object
ALTER TABLE "round_scorecard_uploads" RENAME TO "round_scorecard_imports";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_pkey" TO "round_scorecard_imports_pkey";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_status_check" TO "round_scorecard_imports_status_check";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_single_event_check" TO "round_scorecard_imports_single_event_check";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_uploaded_by_player_id_user_id_fk" TO "round_scorecard_imports_uploaded_by_player_id_user_id_fk";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_tournament_id_tournaments_id_fk" TO "round_scorecard_imports_tournament_id_tournaments_id_fk";--> statement-breakpoint
ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_match_id_matches_id_fk" TO "round_scorecard_imports_match_id_matches_id_fk";--> statement-breakpoint
ALTER SEQUENCE "round_scorecard_uploads_id_seq" RENAME TO "round_scorecard_imports_id_seq";--> statement-breakpoint
CREATE VIEW "round_scorecard_uploads" AS SELECT * FROM "round_scorecard_imports";
