import { execFileSync } from "node:child_process";

import { currentE2eServers } from "../scripts/dev/e2e-servers";

const { port, unreachablePort, databaseUrl } = currentE2eServers();

export const e2eDatabaseEnv = {
  DATABASE_URL: databaseUrl,
  DATABASE_DRIVER: "node-postgres",
  DATABASE_LOCAL_SOCKET: "",
};

export const E2E_GOOGLE_CLIENT_ID = "e2e-google-client";

export const e2eOrigin = `http://localhost:${port}`;
export const unreachableDatabaseOrigin = `http://localhost:${unreachablePort}`;

export const unreachableDatabaseEnv = {
  ...e2eDatabaseEnv,
  DATABASE_URL: "postgresql://postgres@127.0.0.1:1/unreachable",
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

export function mintSignInLink(email: string, origin: string | undefined) {
  const link = pnpmOnE2eDatabase(["db:sign-in", email], { AUTH_URL: origin });
  return new URL(link.trim());
}
