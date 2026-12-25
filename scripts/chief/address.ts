#!/usr/bin/env node
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";

export type OrcaReply =
  | { ok: true; result: unknown }
  | { ok: false; error: { code: string; message: string } };

type Orca = (...args: string[]) => Promise<OrcaReply>;

interface Address {
  terminal: string;
  run: string | null;
}

interface Message {
  subject: string;
  body: string;
}

const ORCA_TIMEOUT_MS = 30_000;
const TERMINAL_GONE = ["terminal_handle_stale", "terminal_not_found"];
const USAGE =
  'Usage: pnpm chief:here | pnpm chief:tell --subject "<subject>" --body "<body>"';

export async function recordChief(file: string, terminal: string, orca: Orca) {
  const reply = await orca("orchestration", "run-current");
  const run = reply.ok
    ? (reply.result as { runId: string | null }).runId
    : null;
  const address: Address = { terminal, run };
  writeFileSync(file, `${JSON.stringify(address, null, 2)}\n`);
}

export async function tellChief(file: string, message: Message, orca: Orca) {
  if (!existsSync(file)) throw notRunning("none has recorded its terminal");
  const { terminal } = JSON.parse(readFileSync(file, "utf8")) as Address;
  const shown = resultOf(
    await orca("terminal", "show", "--terminal", terminal),
    terminal,
  ) as { terminal: { connected: boolean; agentIdentity?: string | null } };
  if (!shown.terminal.connected || !shown.terminal.agentIdentity)
    throw notRunning(`its session in ${terminal} has ended`);
  resultOf(
    await orca(
      "orchestration",
      "send",
      "--to",
      terminal,
      "--type",
      "merge_ready",
      "--subject",
      message.subject,
      "--body",
      message.body,
    ),
    terminal,
  );
}

function resultOf(reply: OrcaReply, terminal: string): unknown {
  if (reply.ok) return reply.result;
  if (TERMINAL_GONE.includes(reply.error.code))
    throw notRunning(`its terminal ${terminal} is gone`);
  throw new Error(
    `Orca failed: ${reply.error.message}. The Chief of Staff may not have your message. Tell the human.`,
  );
}

function notRunning(reason: string): Error {
  return new Error(
    `No Chief of Staff is running: ${reason}. Your message was not sent. Tell the human what it said instead.`,
  );
}

const exec = promisify(execFile);

const cliOrca: Orca = async (...args) => {
  const command = process.env.ORCA_CLI_COMMAND;
  if (!command)
    throw new Error(
      "This session is not in an Orca terminal, so it can't reach the Chief of Staff. Tell the human.",
    );
  const running = exec(command, [...args, "--json"], {
    timeout: ORCA_TIMEOUT_MS,
  });
  running.child.stdin?.end();
  const { stdout } = await running.catch((error: { stdout?: string }) => {
    if (error.stdout) return { stdout: error.stdout };
    throw error;
  });
  return JSON.parse(stdout) as OrcaReply;
};

async function addressFile(): Promise<string> {
  const { stdout } = await exec("git", [
    "rev-parse",
    "--path-format=absolute",
    "--git-common-dir",
  ]);
  return join(stdout.trim(), "chief-of-staff.json");
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { subject: { type: "string" }, body: { type: "string" } },
  });
  const { subject, body } = values;
  const [command, ...extra] = positionals;
  if (command === "here" && extra.length === 0) {
    const terminal = process.env.ORCA_TERMINAL_HANDLE;
    if (!terminal)
      throw new Error(
        "This session is not in an Orca terminal, so no session can reach it with pnpm chief:tell. Tell the human.",
      );
    await recordChief(await addressFile(), terminal, cliOrca);
    console.log(`pnpm chief:tell now reaches this session, in ${terminal}.`);
  } else if (command === "tell" && extra.length === 0 && subject && body) {
    await tellChief(await addressFile(), { subject, body }, cliOrca);
    console.log("Sent to the Chief of Staff.");
  } else throw new Error(USAGE);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
