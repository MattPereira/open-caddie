DELETE FROM "rounds"
WHERE "rounds"."tournament_id" IS NULL
  AND "rounds"."match_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "round_scores"
    WHERE "round_scores"."round_id" = "rounds"."id"
      AND ("round_scores"."strokes" IS NOT NULL OR "round_scores"."putts" IS NOT NULL)
  )
  AND NOT EXISTS (
    SELECT 1 FROM "greenies" WHERE "greenies"."round_id" = "rounds"."id"
  );
