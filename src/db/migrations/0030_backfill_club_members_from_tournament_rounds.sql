-- Standings count Club Members only (#346), so every Player who already has a
-- Round in a Club's Tournaments becomes one of its Club Members, joined on
-- their earliest Tournament date there. Existing rows are kept as they are.
INSERT INTO "club_members" ("club_id", "player_id", "joined_at")
SELECT "seasons"."club_id", "rounds"."player_id", MIN("tournaments"."date")::timestamp
FROM "rounds"
INNER JOIN "tournaments" ON "tournaments"."id" = "rounds"."tournament_id"
INNER JOIN "seasons" ON "seasons"."id" = "tournaments"."season_id"
GROUP BY "seasons"."club_id", "rounds"."player_id"
ON CONFLICT ("club_id", "player_id") DO NOTHING;
