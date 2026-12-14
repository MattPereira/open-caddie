import { execFileSync } from "node:child_process";

export const e2eDatabaseEnv = {
  DATABASE_URL:
    process.env.E2E_DATABASE_URL ??
    "postgresql:///open_caddie_e2e?host=/var/run/postgresql",
  DATABASE_DRIVER: "node-postgres",
  DATABASE_LOCAL_SOCKET: "",
};

export function pnpmOnE2eDatabase(
  args: string[],
  env: Record<string, string | undefined> = {},
) {
  return execFileSync("pnpm", ["-s", ...args], {
    env: { ...process.env, ...e2eDatabaseEnv, ...env },
    encoding: "utf8",
    stdio: "pipe",
  });
}
