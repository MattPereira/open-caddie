import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const seedRoutesFile = join(tmpdir(), "open-caddie-e2e-seed-routes.txt");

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
