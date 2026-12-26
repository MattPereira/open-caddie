DELETE FROM "rounds"
WHERE "tournament_id" IS NULL
  AND "match_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "round_scores" WHERE "round_scores"."round_id" = "rounds"."id"
  );
