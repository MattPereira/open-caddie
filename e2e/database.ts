import { execFileSync } from "node:child_process";

// Its own database, never the dev server's: that one may hold a copy of prod.
export const e2eDatabaseEnv = {
  DATABASE_URL:
    process.env.E2E_DATABASE_URL ??
    "postgresql:///open_caddie_e2e?host=/var/run/postgresql",
  DATABASE_DRIVER: "node-postgres",
  // A socket wins over DATABASE_URL and connects to DATABASE_NAME, the dev
  // database in a dev env. Set but empty, no env file can switch it on.
  DATABASE_LOCAL_SOCKET: "",
};

/**
 * Runs a repo script against the e2e database. Setup shells out because e2e
 * code never imports src. Output is piped, so it stays out of the report; on
 * failure, stderr is in the thrown error.
 */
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
