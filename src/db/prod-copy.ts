import { pgCode } from "@/lib/pg-errors";

import {
  type AppliedMigration,
  findMigrationDrift,
  type RepoMigration,
} from "./migration-drift";
import { readAppliedMigrations, readRepoMigrations } from "./read-migrations";

const UNDEFINED_DATABASE = "3D000";
const REFRESH =
  "`pnpm db:copy-prod`, which replaces the copy for every checkout on this machine.";

export async function requireCurrentProdCopy(copyUrl: string) {
  const mismatch = prodCopyMismatch(
    await readProdCopy(copyUrl),
    readRepoMigrations(),
  );
  if (mismatch) throw new Error(mismatch);
}

async function readProdCopy(copyUrl: string) {
  try {
    return await readAppliedMigrations(copyUrl);
  } catch (error) {
    if (pgCode(error) !== UNDEFINED_DATABASE) throw error;
    throw new Error(
      "There is no local copy of prod yet. Run `pnpm db:copy-prod`.",
      { cause: error },
    );
  }
}

/** @internal The message's cases are unit-tested through it. */
export function prodCopyMismatch(
  applied: AppliedMigration[],
  repo: RepoMigration[],
) {
  const appliedWhens = new Set(applied.map((row) => row.createdAt));
  const lacking = repo
    .filter((migration) => !appliedWhens.has(migration.when))
    .map((migration) => migration.tag);
  const drift = findMigrationDrift(applied, repo);
  const unknown = drift.filter(({ kind }) => kind === "missing").length;
  const tagsOf = (wanted: "edited" | "skipped") =>
    drift.flatMap((d) => (d.kind === wanted ? [d.tag] : [])).join(", ");
  const edited = tagsOf("edited");
  const skipped = tagsOf("skipped");
  if (!lacking.length && !drift.length) return undefined;

  const extra = `the copy has ${unknown} migration${unknown === 1 ? "" : "s"} this branch doesn't`;
  const afterRefresh = [
    skipped &&
      ` If it still lacks ${skipped}, that migration is older than prod's newest, so it never runs: delete it and run \`pnpm db:generate\` again.`,
    edited &&
      ` If it still ran another version of ${edited}, prod has run that migration: restore the file and put the change in a new one (\`pnpm db:generate\`).`,
  ].join("");
  if (!unknown && !edited) {
    return `The local copy of prod is behind this branch: it lacks ${lacking.join(", ")}. Run ${REFRESH}${afterRefresh}`;
  }
  if (!lacking.length && !edited) {
    return `This branch is behind the local copy of prod: ${extra}. Rebase onto origin/main. If it still doesn't match, run ${REFRESH}`;
  }
  const differences = [
    lacking.length && `the copy lacks ${lacking.join(", ")}`,
    unknown && extra,
    edited && `the copy ran another version of ${edited}`,
  ].filter(Boolean);
  return `The local copy of prod and this branch have different migrations: ${differences.join("; ")}. Rebase onto origin/main, then run ${REFRESH}${afterRefresh}`;
}
