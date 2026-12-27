import { findMigrationDrift, type MigrationDrift } from "./migration-drift";
import { loadDatabaseUrl } from "./env";
import { readAppliedMigrations, readRepoMigrations } from "./read-migrations";

const drift = findMigrationDrift(
  await readAppliedMigrations(loadDatabaseUrl()),
  readRepoMigrations(),
);
if (drift.length > 0) {
  console.error(
    [
      "Applied migrations differ from src/db/migrations; drizzle would skip these silently:",
      ...drift.map(formatDrift),
    ].join("\n"),
  );
  process.exit(1);
}
console.log("Applied migrations match src/db/migrations.");

function formatDrift(drift: MigrationDrift) {
  const { problem, prodFix, previewFollowUp } = reportFor(drift);
  return `  - ${problem}\n    Fix: ${isPreview() ? previewFix(previewFollowUp) : prodFix}`;
}

function reportFor(drift: MigrationDrift): {
  problem: string;
  prodFix: string;
  previewFollowUp?: string;
} {
  switch (drift.kind) {
    case "edited":
      return {
        problem: `${drift.tag} was edited after it was applied`,
        prodFix:
          "restore the migration as applied and put the change in a new migration (`pnpm db:generate`).",
      };
    case "missing":
      return {
        problem: `the migration applied with timestamp ${drift.createdAt} is no longer in the repo`,
        prodFix: "restore the removed migration file.",
      };
    case "skipped":
      return {
        problem: `${drift.tag} is older than the newest applied migration, so it would never run`,
        prodFix:
          "it never ran here, so delete it and run `pnpm db:generate` again to give it a newer timestamp.",
        previewFollowUp:
          "If it still fails, this branch's migration is older than one production has: delete it and run `pnpm db:generate` again.",
      };
  }
}

function isPreview() {
  return process.env.VERCEL_ENV === "preview";
}

function previewFix(followUp: string | undefined) {
  const branch = process.env.VERCEL_GIT_COMMIT_REF ?? "<git-branch>";
  const reset = `reset preview/${branch} from production in Neon, then redeploy.`;
  return followUp ? `${reset} ${followUp}` : reset;
}
