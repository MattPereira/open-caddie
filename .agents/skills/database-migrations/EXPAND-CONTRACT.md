# Expand/contract

A chain of PRs, each its own production deploy, each safe to roll back to the one before. Each step's `db:check-deploy-safe` runs against the previous step's code.

- **[Columns](#columns)**: rename or type change, three steps.
- **[Tables](#tables)**: rename, two steps.

## Columns

| Step | Schema | Code | Safe because |
| --- | --- | --- | --- |
| **Expand** | add the new column, backfill it | writes old + new, reads old | old code ignores the new column |
| **Switch** | backfill again, catching rows written during rollout | reads new, drops old from `schema.ts` | expand's code still works if you roll back |
| **Contract** | drop the old column | — | no live code uses it any more |

1. **Expand.** Additive migration: add the new column with a default (or nullable), then backfill it from the old one in an idempotent custom migration (`UPDATE ... SET new = old WHERE new IS DISTINCT FROM old`). `schema.ts` holds both. The code writes both and reads the old one.
2. **Switch.** Re-run the backfill as a new custom migration first: it catches rows the pre-expand code wrote during expand's rollout. Reads move to the new column, and the TypeScript rename of keys and callers lands here. The old column leaves `schema.ts` and the code as the drop row of [Breaking statements](SKILL.md#breaking-statements) says.
3. **Contract.** That row's drop, under its `deploy-safe` reason and `squawk-ignore ban-drop-column`. Remaining transition code (claim fallbacks) goes too.

### Rules

- **Rolling back from switch to expand reads the old column, which switch stopped writing.** Fine for a column written rarely. For one written often, split switch in two: reads move while writes still go to both, then the next PR stops writing the old column and removes it from `schema.ts`.
- **Session claims are schema too.** A signed-in user's JWT holds the claims written at sign-in, for the session's lifetime. Expand writes both claim names at sign-in. Switch backfills in the `jwt` callback on every call (`token.new ??= token.old`) and reads the new one. Contract removes the old claim and the backfill; a token idle since before switch loses the claim until its user signs in again.

## Tables

The table is renamed and a view takes its old name. Postgres writes through a single-table `SELECT *` view, so the live code keeps reading and writing the old name, with no copy and no dual-write. Foreign keys follow the table.

| Step | Schema | Code | Safe because |
| --- | --- | --- | --- |
| **Expand** | rename the table and the names derived from it; a view takes the old name | uses the new name | old code reads and writes through the view |
| **Contract** | drop the view | — | no live code uses the old name |

1. **Expand.**
   1. Rename the table, its constraint and index names and its export in `schema.ts`, and move every caller, raw SQL string and script to the new name.
   2. `pnpm db:generate:rename --name rename_<old>_to_<new>`. It answers drizzle-kit's "created or renamed" prompt with the rename, which plain `db:generate` can't do without a terminal (`--custom` would keep the old snapshot). Linux only: it needs util-linux `script`.
   3. drizzle-kit emits the `RENAME TO`, then drops and re-adds every foreign key and check whose name holds the table name. Replace each drop/add pair with `ALTER TABLE ... RENAME CONSTRAINT`. List what else needs renaming (the primary key, the id sequence, indexes, other tables' foreign keys to it) against a local copy of prod:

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

   5. `pnpm db:generate` again prints "No schema changes": drizzle-kit diffs snapshots, so it never sees the view. `db:check-migrations` passes too.

   Done when `git grep <old> -- ':!src/db/migrations' ':!.agents'` finds nothing, and the catalog query, run after migrating the local copy, returns no rows.
2. **Contract.** Drop the view in a custom migration (`pnpm db:generate --custom --name drop_<old>_view`):

   ```sql
   -- deploy-safe: contract of #<parent>, expand deployed; no live code uses the old name
   -- squawk-ignore ban-drop-view
   DROP VIEW IF EXISTS "round_scorecard_uploads";
   ```

### Rules

- **A table rename ships alone.** `SELECT *` fixes the view's column list when it is created, so no other change touches the table until contract is deployed. That also keeps the expand migration to renames, which is what lets one file-level ignore cover it.
- **`db:check-deploy-safe` may not exercise the table.** It runs only main's tests, which can pass without querying the renamed table. What works through the view on Postgres 18: insert leaving out the serial id, `INSERT ... RETURNING`, `UPDATE`, `DELETE`, `ON CONFLICT DO NOTHING` and `DO UPDATE`, and Drizzle's insert, update and select on the old `schema.ts`. Checks and foreign keys still fire, naming the new table.
