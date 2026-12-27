-- Every Round belongs to a Tournament or a Match (#877). 0043 deleted the empty
-- Rounds with neither; a Round with no Event that is left has scores, so this
-- stops rather than delete it, and names it.
DO $$
DECLARE
  stray text;
BEGIN
  SELECT string_agg("id"::text, ', ' ORDER BY "id") INTO stray
  FROM "rounds"
  WHERE "tournament_id" IS NULL AND "match_id" IS NULL;
  IF stray IS NOT NULL THEN
    RAISE EXCEPTION 'Rounds with no Event remain: %. Give each a Tournament or a Match, or delete it, then migrate again.', stray;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "rounds" ADD CONSTRAINT "rounds_has_event_check" CHECK ("rounds"."tournament_id" is not null or "rounds"."match_id" is not null);
