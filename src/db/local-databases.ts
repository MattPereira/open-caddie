import { readFileSync } from "node:fs";
import { Client } from "pg";

import { assertLocalConnection, type ConnectionEnv } from "./connection";
import { WORKTREE_DATABASE_PREFIX } from "./env";

// The local databases tooling creates for itself, and how `pnpm db:prune`
// decides one is stale. Each is stamped with a COMMENT ON DATABASE naming what
// keeps it alive: a worktree's checkout path, or the process that created it.

export type LocalDatabase = {
  name: string;
  comment: string | null;
  connections: number;
};

export type Owner = { pid: number; start?: string };

type Stamp = { checkout?: string; owner?: Owner };

const WORKTREE_DATABASE = new RegExp(`^${WORKTREE_DATABASE_PREFIX}[a-f0-9]+$`);
const OWNED_DATABASE = /^oc_test_[a-f0-9]+_(template|w\d+)$/;
const RUN_WORKER = /^(oc_test_[a-f0-9]+)_w\d+$/;

export function checkoutComment(checkout: string) {
  return JSON.stringify({ checkout } satisfies Stamp);
}

export function ownerComment(owner: Owner) {
  return JSON.stringify({ owner } satisfies Stamp);
}

// Without `worktrees` it can't tell a gone worktree from a live one, so it
// keeps every worktree database and judges only test runs' databases.
export function staleDatabases(
  databases: LocalDatabase[],
  live: { worktrees?: Set<string>; ownerAlive: (owner: Owner) => boolean },
) {
  const comments = new Map(databases.map((d) => [d.name, d.comment]));
  // A worker creates its database and only then stamps it, so in between it
  // belongs to its run: the run's template carries the owner.
  const owner = (name: string) => {
    const run = RUN_WORKER.exec(name)?.[1];
    return (
      parseStamp(comments.get(name) ?? null).owner ??
      (run
        ? parseStamp(comments.get(`${run}_template`) ?? null).owner
        : undefined)
    );
  };
  // CREATE DATABASE and its COMMENT are separate statements, so an unstamped
  // database may be one another process is creating right now: keep it.
  return databases
    .filter((database) => database.connections === 0)
    .filter(({ name, comment }) => {
      if (WORKTREE_DATABASE.test(name)) {
        const { checkout } = parseStamp(comment);
        return (
          live.worktrees !== undefined &&
          checkout !== undefined &&
          !live.worktrees.has(checkout)
        );
      }
      if (OWNED_DATABASE.test(name)) {
        const stamp = owner(name);
        return stamp !== undefined && !live.ownerAlive(stamp);
      }
      return false;
    })
    .map(({ name }) => name);
}

function parseStamp(comment: string | null): Stamp {
  if (!comment) return {};
  try {
    return JSON.parse(comment) as Stamp;
  } catch {
    return {};
  }
}

export async function ensureWorktreeDatabase(
  url: string,
  checkout: string,
  env: ConnectionEnv,
) {
  const name = databaseName(url);
  return withServerClient(url, env, async (client) => {
    const { rowCount } = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [name],
    );
    if (rowCount) return { created: false };
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    await stampDatabase(client, name, checkoutComment(checkout));
    return { created: true };
  });
}

export function dropWorktreeDatabase(url: string, env: ConnectionEnv) {
  return withServerClient(url, env, (client) =>
    client.query(
      `DROP DATABASE IF EXISTS ${client.escapeIdentifier(databaseName(url))} WITH (FORCE)`,
    ),
  );
}

export function listLocalDatabases(url: string, env: ConnectionEnv) {
  return withServerClient(url, env, async (client) => {
    const { rows } = await client.query<LocalDatabase>(`
      SELECT d.datname AS name,
             shobj_description(d.oid, 'pg_database') AS comment,
             (SELECT count(*) FROM pg_stat_activity a WHERE a.datid = d.oid)::int AS connections
      FROM pg_database d
      WHERE NOT d.datistemplate
      ORDER BY d.datname`);
    return rows;
  });
}

export function dropDatabases(
  url: string,
  env: ConnectionEnv,
  names: string[],
) {
  return withServerClient(url, env, async (client) => {
    for (const name of names) {
      // No FORCE: a connection that opened since the listing means it's in use.
      await client.query(
        `DROP DATABASE IF EXISTS ${client.escapeIdentifier(name)}`,
      );
    }
  });
}

export function stampDatabase(client: Client, name: string, comment: string) {
  return client.query(
    `COMMENT ON DATABASE ${client.escapeIdentifier(name)} IS ${client.escapeLiteral(comment)}`,
  );
}

export function currentOwner(pid = process.pid): Owner {
  return { pid, start: processStart(pid) };
}

// Linux only: elsewhere `start` is undefined and a live pid is taken at its
// word, so a reused pid can keep a stale database until the next sweep.
export function ownerAlive(owner: Owner) {
  if (!pidExists(owner.pid)) return false;
  return owner.start === undefined || processStart(owner.pid) === owner.start;
}

function processStart(pid: number) {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    // Field 22, counted after the parenthesised command name, which may itself
    // hold spaces.
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
  } catch {
    return undefined;
  }
}

function pidExists(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function databaseName(url: string) {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

// CREATE and DROP DATABASE can't run while connected to the target, so these
// connect to the server's `postgres` database.
async function withServerClient<T>(
  url: string,
  env: ConnectionEnv,
  run: (client: Client) => Promise<T>,
) {
  const server = new URL(url);
  server.pathname = "/postgres";
  const config = { connectionString: server.toString() };
  assertLocalConnection(config, env);
  const client = new Client(config);
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}
