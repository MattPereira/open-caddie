import { spawn, type ChildProcess } from "node:child_process";

import { exitUnlessProdCopyIsCurrent } from "@/db/prod-copy";

import { requireProdCopyUrl } from "./local";
import { PROD_COPY_DATABASE } from "./prod-copy-url";

class ExitError extends Error {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;

  constructor(
    name: string,
    code: number | null,
    signal: NodeJS.Signals | null,
  ) {
    super(`${name} exited with ${code ?? signal}`);
    this.code = code;
    this.signal = signal;
  }
}

const copyUrl = requireProdCopyUrl();
const serverUrl = new URL(copyUrl);
serverUrl.pathname = "/postgres";

const [command, ...rest] = process.argv.slice(2);
if (command === "copy") await copy();
else if (command === "dev") {
  await exitUnlessProdCopyIsCurrent(copyUrl);
  await run("next", ["dev"], copyUrl).catch(ignoreInterrupt);
} else if (command === "sign-in") {
  await exitUnlessProdCopyIsCurrent(copyUrl);
  await run("pnpm", ["-s", "db:sign-in", ...rest], copyUrl);
} else
  throw new Error(
    "Usage: tsx scripts/seed/prod-copy.ts <copy | dev | sign-in>",
  );

async function copy() {
  if (!process.env.PROD_READONLY_DATABASE_URL) {
    throw new Error("PROD_READONLY_DATABASE_URL is not set");
  }
  await run("psql", [
    "-q",
    "-v",
    "ON_ERROR_STOP=1",
    serverUrl.toString(),
    "-c",
    `drop database if exists ${PROD_COPY_DATABASE} with (force)`,
    "-c",
    `create database ${PROD_COPY_DATABASE}`,
  ]);
  await run("psql", ["-q", copyUrl, "-c", "drop schema public cascade"]);
  await exited(
    spawn(
      "bash",
      [
        "-c",
        `set -o pipefail
        pg_dump "$PROD_READONLY_DATABASE_URL" --no-owner --no-acl \\
          --schema=public --schema=drizzle \\
          --exclude-table-data=public.account \\
          --exclude-table-data=public.session \\
          --exclude-table-data='public."verificationToken"' \\
          | sed '/ SET (pg_attver=[0-9]*);$/d' \\
          | psql -q -o /dev/null -v ON_ERROR_STOP=1 "$COPY_URL"`,
      ],
      { stdio: "inherit", env: { ...process.env, COPY_URL: copyUrl } },
    ),
    "pg_dump | psql",
  );
  await run("pnpm", ["db:migrate"], copyUrl);
  console.log(`Copied prod into ${PROD_COPY_DATABASE}.`);
}

function run(cmd: string, args: string[], databaseUrl?: string) {
  const env = databaseUrl
    ? { ...process.env, DATABASE_URL: databaseUrl }
    : process.env;
  return exited(spawn(cmd, args, { stdio: "inherit", env }), cmd);
}

function exited(child: ChildProcess, name: string) {
  return new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new ExitError(name, code, signal));
    });
  });
}

function ignoreInterrupt(error: unknown) {
  const interrupted =
    error instanceof ExitError &&
    (error.signal === "SIGINT" || error.code === 130);
  if (!interrupted) throw error;
}
