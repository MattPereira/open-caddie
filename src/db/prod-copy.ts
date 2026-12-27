import {
  type AppliedMigration,
  findMigrationDrift,
  type RepoMigration,
} from "./migration-drift";
import { readAppliedMigrations, readRepoMigrations } from "./read-migrations";

const UNDEFINED_DATABASE = "3D000";
const REFRESH =
  "run `pnpm db:copy-prod`, which replaces the copy for every checkout on this machine.";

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
    if ((error as { code?: string }).code !== UNDEFINED_DATABASE) throw error;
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
  const edited = drift.flatMap((d) => (d.kind === "edited" ? [d.tag] : []));

  const extra = `the copy has ${unknown} migration${unknown === 1 ? "" : "s"} this branch doesn't`;
  if (!lacking.length && !unknown && !edited.length) return undefined;
  if (!unknown && !edited.length) {
    return `The local copy of prod is behind this branch: it lacks ${lacking.join(", ")}. ${REFRESH.replace("run", "Run")}`;
  }
  if (!lacking.length && !edited.length) {
    return `This branch is behind the local copy of prod: ${extra}. Rebase onto origin/main. If it still doesn't match, ${REFRESH}`;
  }
  const differences = [
    ...(lacking.length ? [`the copy lacks ${lacking.join(", ")}`] : []),
    ...(unknown ? [extra] : []),
    ...(edited.length
      ? [`the copy ran another version of ${edited.join(", ")}`]
      : []),
  ];
  return `The local copy of prod and this branch have different migrations: ${differences.join("; ")}. Rebase onto origin/main, then ${REFRESH}`;
}
