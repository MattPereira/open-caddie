import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Not the seed's default file, which a dev seed overwrites with other ids.
export const seedRoutesFile = join(tmpdir(), "open-caddie-e2e-seed-routes.txt");

/**
 * The path of the one seeded page titled `title`: its description's first
 * field, before any ", " or ": " (e.g. "Four-Ball Match at Bethpage Black").
 * Serial ids are only expected, so tests look pages up by what they show.
 */
export function seededPath(title: string) {
  const paths = readFileSync(seedRoutesFile, "utf8")
    .split("\n")
    .flatMap((line) => {
      const [, path, description = ""] = /^(\S+)\s+(.*)$/.exec(line) ?? [];
      return description.split(/[,:] /)[0] === title ? [path] : [];
    });
  if (paths.length !== 1) {
    throw new Error(
      `Expected one seeded page titled "${title}", found ${paths.length}`,
    );
  }
  return paths[0];
}
