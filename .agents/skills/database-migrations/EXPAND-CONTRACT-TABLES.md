# Expand/contract: tables

The table is renamed and a view takes its old name. Postgres writes through a single-table `SELECT *` view, so the live code keeps reading and writing the old name, with no copy and no dual-write. Foreign keys follow the table.

| Step | Schema | Code | Safe because |
| --- | --- | --- | --- |
| **Expand** | rename the table and the names derived from it; a view takes the old name | uses the new name | old code reads and writes through the view |
| **Contract** | drop the view | — | no live code uses the old name |

1. **Expand.**
   1. Rename the table, its constraint and index names and its export in `schema.ts`, and move every caller, raw SQL string and script to the new name.
   2. `pnpm db:generate --custom --name rename_<old>_to_<new>`, then `pnpm db:snapshot`. `--custom` writes an empty SQL file and copies the previous snapshot, old names and all. `db:snapshot` rewrites that copy from `schema.ts`, so the next `db:generate` doesn't see the rename again. Plain `db:generate` would stop to ask "created or renamed", which an agent can't answer.
   3. Write the SQL yourself: the `RENAME TO`, then an `ALTER TABLE ... RENAME CONSTRAINT` for every constraint whose name holds the table name. List them, and the id sequence and free-standing indexes, against a local copy of prod:

      ```sql
      SELECT 'constraint', conrelid::regclass::text, conname FROM pg_constraint
        WHERE conname LIKE '%round_scorecard_uploads%' AND contype <> 'n'
      UNION ALL
      SELECT 'relation', relkind::text, relname FROM pg_class c
        WHERE relkind IN ('i', 'S') AND relname LIKE '%round_scorecard_uploads%'
          AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conindid = c.oid);
      ```

      A constraint rename renames its index too, so the second half lists only free-standing indexes and sequences. Postgres 18 also names NOT NULL constraints after the table (`*_not_null`); drizzle doesn't track them, so they keep the old name.
   4. End with the view, and head the file with its reason and one file-level ignore:

      ```sql
      -- deploy-safe: expand of #<parent>; a view keeps the old name, so live code reads and writes through it
      -- squawk-ignore-file renaming-table, renaming-object
      ALTER TABLE "round_scorecard_uploads" RENAME TO "round_scorecard_imports";--> statement-breakpoint
      ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_pkey" TO "round_scorecard_imports_pkey";--> statement-breakpoint
      ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_status_check" TO "round_scorecard_imports_status_check";--> statement-breakpoint
      ALTER TABLE "round_scorecard_imports" RENAME CONSTRAINT "round_scorecard_uploads_match_id_matches_id_fk" TO "round_scorecard_imports_match_id_matches_id_fk";--> statement-breakpoint
      -- ...the other checks and foreign keys
      ALTER SEQUENCE "round_scorecard_uploads_id_seq" RENAME TO "round_scorecard_imports_id_seq";--> statement-breakpoint
      CREATE VIEW "round_scorecard_uploads" AS SELECT * FROM "round_scorecard_imports";
      ```

   5. `pnpm test src/db/snapshot` passes: the snapshot matches `schema.ts`, and the database the migrations build has every name it holds, so a constraint or sequence the SQL missed fails here. drizzle-kit diffs snapshots, so it never sees the view. `db:check-migrations` passes too.

   Done when `git grep <old> -- ':!src/db/migrations' ':!.agents'` finds nothing, and the catalog query, run after migrating the local copy, returns no rows.
2. **Contract.** Drop the view in a custom migration (`pnpm db:generate --custom --name drop_<old>_view`, then `pnpm db:snapshot`: the copied snapshot's keys come out of order, which fails `src/db/snapshot.test.ts`):

   ```sql
   -- deploy-safe: contract of #<parent>, expand deployed; no live code uses the old name
   -- squawk-ignore ban-drop-view
   DROP VIEW IF EXISTS "round_scorecard_uploads";
   ```

## Rules

- **A table rename ships alone.** `SELECT *` fixes the view's column list when it is created, so no other change touches the table until contract is deployed. That also keeps the expand migration to renames, which is what lets one file-level ignore cover it.
- **`db:check-deploy-safe` may not exercise the table.** It runs only main's tests, which can pass without querying the renamed table. What works through the view on Postgres 18: insert leaving out the serial id, `INSERT ... RETURNING`, `UPDATE`, `DELETE`, `ON CONFLICT DO NOTHING` and `DO UPDATE`, and Drizzle's insert, update and select on the old `schema.ts`. Checks and foreign keys still fire, naming the new table.
