---
name: database-migrations
description: Schema changes and Drizzle migrations. Use when planning a schema change, editing `src/db/schema.ts` or `src/db/migrations/`, or a build or CI failing `db:check-migrations` / `db:check-breaking` / `db:check-deploy-safe`.
---

# Database migrations

## Rules

1. **Compatible with the deployed code.** The Vercel build migrates before `next build`, so the previous deployment runs on the new schema, and keeps running on it if the build fails. A [breaking statement](#breaking-statements) ships split across deploys.
2. **Applied migrations are frozen.** Drizzle records applied migrations by timestamp and skips an edited one, so the database drifts from the repo. `db:check-migrations` fails the build on an edited, missing or out-of-order migration and names the fix. Merged: write a new migration. Pushed but unmerged: you may edit it, then ask the human to reset `preview/<git-branch>` from `production` in Neon, and re-run the Preview workflow (`gh workflow run preview.yml --ref <branch>`).
3. **Existing rows survive.** A new NOT NULL column gets a default or a backfill. Data that fills a column or table a migration creates goes in that migration, after its DDL. A fix to data that already exists, with no schema change, goes in a custom migration. Either way, the data statements are idempotent.
4. **A custom migration is `pnpm db:generate --custom --name <what>`, then `pnpm db:snapshot`.** `--custom` writes an empty SQL file and a copy of the previous snapshot (keys out of order, old names kept). `db:snapshot` rewrites the copy from `schema.ts`; skip it and `src/db/snapshot.test.ts` fails, and the next `db:generate` proposes the rename again.

## Planning a schema change

Classify every statement the change needs against [Breaking statements](#breaking-statements):

- None breaking: one issue, and planning ends there. The rest of this section files a chain.
- Any breaking: a **chain**, the steps its row names, each its own PR and production deploy.

A table rename also needs:

- **A test on main that writes the table.** `db:check-deploy-safe` proves old code still writes through expand's view only by running main's integration tests. If none writes the table through its module, the chain's first step adds one: a feature test, kept after the chain.
- **New names free of export collisions.** `pnpm check:export-collisions` fails when a module entry point exports a name `src/db/schema.ts` exports. Pick the new table and export names so that the rename passes it.

Write the first step concretely. Write each later step as **intent**: what it drops or removes, and its done-when checks, in terms of behaviour and schema, since the earlier step's code does not exist yet. File the parent, then each step in order, each blocked by the one before:

```sh
set -eo pipefail
issue_number() { gh issue create "$@" | sed 's|.*/||'; }
parent=$(issue_number --title "<the change>" --body "<the change and its chain>")
prev=$(issue_number --parent "$parent" --label expand-contract \
  --title "<Step>: <...>" --body "<the step>")
# then, for each later step in order:
prev=$(issue_number --parent "$parent" --blocked-by "$prev" --label expand-contract \
  --title "<Step>: <...>" --body "Starts once the production deploy of #$prev succeeded.

<the step, as intent>")
```

Show the human the filed chain: the parent and every step, with its blocker. Once they confirm it, label the first step only: `gh issue edit <first step> --add-label agent:implement`. `expand-contract.yml` starts each later step once its blockers' PRs are in production, and the review merges a clean step's PR (see the `expand-contract.yml` header).

Done when every step is filed under the parent with its blocker and `expand-contract` label, and the first step carries `agent:implement` after the human's confirmation.

## Implementing a change

The ticket is the change's whole scope. A later chain step's ticket ends with the earlier step's merged PR; where they disagree, the PR wins. When it turns out wrong (it needs more, or a later step's intent no longer fits), say so in the PR body's Summary (`pr` skill) for the reviewer to flag.

1. Edit `src/db/schema.ts`.
2. `pnpm db:generate`, then `pnpm db:check-breaking`, and classify every statement in the new SQL against [Breaking statements](#breaking-statements). `db:generate` asking whether a column or table was created or renamed means the change reads as a rename: stop it. A table rename's SQL is yours to write. A step of a column rename or type change: read [EXPAND-CONTRACT-COLUMNS.md](EXPAND-CONTRACT-COLUMNS.md) for what the step contains; of a table rename, [EXPAND-CONTRACT-TABLES.md](EXPAND-CONTRACT-TABLES.md).
3. When the new schema needs data the seed lacks, add it to `scripts/seed/world.ts` through module entry points.
4. `pnpm check`.
5. **Deploy-safe.** `pnpm db:check-deploy-safe` runs `origin/main`'s integration tests on this branch's migrations, except `src/db/snapshot.integration.test.ts`: in that checkout it would compare this branch's migrations with this branch's snapshot, which `pnpm test` already does. Nor does it run a test of an old migration (one that reads `./migrations/`) that this branch deletes: a drop step deletes the test whose setup writes the dropped tables, since production already ran that migration. It only covers what those tests exercise; [Breaking statements](#breaking-statements) stays the primary guard.
6. Commit and open a PR whose body follows the `pr` skill and says `Closes #<this issue>`: `gh pr create`, or in a Remote AFK run (`/tmp/ticket.md` exists) write the body to `/tmp/pr-body.md` and the workflow opens it.

Done when every statement is classified, each breaking one is split or carries a `deploy-safe` reason, steps 2, 4 and 5 pass, and the PR is open.

## Breaking statements

CI's `pnpm db:check-breaking` runs [squawk](https://squawkhq.com) on migrations new to the branch, with the rules in `.squawk.toml`:

| Statement (squawk rule) | Why live code breaks | Ship it as |
| --- | --- | --- |
| `DROP COLUMN`, `DROP TABLE`, `DROP VIEW` (`ban-drop-*`) | Live code selects every column its `schema.ts` lists (`db.select().from(table)`, Better Auth's Drizzle adapter). | Remove it from `schema.ts` and the code, replace the generated `DROP` with `SELECT 1;`, and drop it in the chain's next step with a custom `DROP ... IF EXISTS`. A table's stop step adds it to `TABLES_AWAITING_THEIR_DROP` in `src/db/snapshot.integration.test.ts`, and its drop step takes it out and deletes any old migration test whose setup writes it (see step 5). |
| Column `RENAME` (`renaming-column`) | Live code uses the old name. | [Expand/contract](EXPAND-CONTRACT-COLUMNS.md). |
| Table `RENAME` (`renaming-table`, `renaming-object` for its constraints and sequence) | Live code uses the old name. | [Expand/contract](EXPAND-CONTRACT-TABLES.md). |
| `ALTER COLUMN ... TYPE` (`changing-column-type`) | Live code reads and writes the old type. | [Expand/contract](EXPAND-CONTRACT-COLUMNS.md). |
| `SET NOT NULL`, `DROP DEFAULT` (`adding-not-nullable-field`, `ban-drop-default`) | Live code inserts rows without the column. | Ship code that always writes the column (and backfill nulls), then the constraint in the chain's next step. |

New tables, new nullable or defaulted columns, new indexes and `DROP NOT NULL` ship in one PR.

A flagged statement the live code does survive (a contract step after its switch deployed, a default no live insert relies on) gets its reason and squawk's ignore on the lines above it:

```sql
-- deploy-safe: contract of #<parent>, switch deployed
-- squawk-ignore ban-drop-column
ALTER TABLE "user" DROP COLUMN IF EXISTS "isAdmin";
```

The reason is a claim for the PR reviewer: write it once you have checked it. squawk reads the ignore line as rule names only, so the reason gets its own line. A migration that is one deploy-safe change throughout, such as a table rename's expand, may instead head the file with its reason and one `-- squawk-ignore-file <rules>` line.
