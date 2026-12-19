import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = process.cwd();

export type Violation = {
  rule: { name: string };
  from: string;
  to: string;
  via?: { name: string }[];
};

type Cruise = {
  config: string;
  configFiles: string[];
  fixtures: Record<string, string>;
  targets: string[];
};

export async function cruiseFixtures({
  config,
  configFiles,
  fixtures,
  targets,
}: Cruise) {
  const dir = await mkdtemp(join(tmpdir(), "cruise-fixtures-"));
  try {
    for (const file of [
      ".dependency-cruiser.cjs",
      "tsconfig.json",
      config,
      ...configFiles,
    ]) {
      await mkdir(dirname(join(dir, file)), { recursive: true });
      await cp(join(ROOT, file), join(dir, file));
    }
    await symlink(join(ROOT, "node_modules"), join(dir, "node_modules"));
    for (const [path, code] of Object.entries(fixtures)) {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), code);
    }
    const { stdout } = await run(
      join(ROOT, "node_modules/.bin/depcruise"),
      ["--config", config, "--output-type", "json", ...targets],
      { cwd: dir },
    ).catch((error: { stdout?: string }) => {
      if (error.stdout) return { stdout: error.stdout };
      throw error;
    });
    const violations: Violation[] = JSON.parse(stdout).summary.violations;
    return violations;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
