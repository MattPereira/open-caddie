import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Not the seed's default file, which a dev seed overwrites with other ids.
export const seedRoutesFile = join(tmpdir(), "open-caddie-e2e-seed-routes.txt");

/**
 * The path of the one seeded page whose description starts with `shows`.
 * Serial ids are only expected, so tests look pages up by what they show.
 */
export function seededPath(shows: string) {
  const paths = readFileSync(seedRoutesFile, "utf8")
    .split("\n")
    .flatMap((line) => {
      const [, path, description] = /^(\S+)\s+(.*)$/.exec(line) ?? [];
      return description?.startsWith(shows) ? [path] : [];
    });
  if (paths.length !== 1) {
    throw new Error(
      `Expected one seeded page showing "${shows}", found ${paths.length}`,
    );
  }
  return paths[0];
}
