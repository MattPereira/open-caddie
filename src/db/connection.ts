import type { ClientConfig } from "pg";

// Shared by `@/db` and the db test setup so both connect, and check locality,
// the same way. Not part of the app's db API: app code imports `@/db`.

export type ConnectionEnv = Record<string, string | undefined>;

export function nodePostgresConfig(
  env: ConnectionEnv,
  connectionString: string,
  database: string | undefined,
): ClientConfig {
  return env.DATABASE_LOCAL_SOCKET
    ? {
        host: env.DATABASE_LOCAL_SOCKET,
        database,
        // oxlint-disable-next-line local/player-domain-term -- Postgres role, not a Player
        user: env.DATABASE_USER,
      }
    : { connectionString };
}

export function assertLocalConnection(
  config: ClientConfig,
  env: ConnectionEnv,
) {
  if (!isLocalConnection(config, env)) {
    throw new Error(
      `Refusing to connect to non-local database host "${connectionHost(config, env)}"`,
    );
  }
}

/** @internal For the db tooling in `src/db/env.ts`. */
export function isLocalConnection(config: ClientConfig, env: ConnectionEnv) {
  const host = connectionHost(config, env);
  return (
    host.startsWith("/") || ["localhost", "127.0.0.1", "::1"].includes(host)
  );
}

function connectionHost(config: ClientConfig, env: ConnectionEnv) {
  if (config.host) return config.host;
  if (!config.connectionString) {
    throw new Error("Database config has neither host nor connectionString");
  }
  const url = new URL(config.connectionString);
  const host = (
    url.searchParams.get("host") ?? decodeURIComponent(url.hostname)
  ).replace(/^\[(.*)\]$/, "$1");
  // pg fills an empty host from PGHOST, then localhost.
  return host || env.PGHOST || "localhost";
}
