#!/usr/bin/env node
import { execFile } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const TIMEOUT_SECONDS = 45;
const RUNS_SCRIPT = fileURLToPath(
  new URL("../../.agents/skills/retro-remote-afk/runs.ts", import.meta.url),
);

type Count = () => Promise<{ stdout: string; stderr: string }>;

const exec = promisify(execFile);

const countRuns: Count = () =>
  exec(process.execPath, [RUNS_SCRIPT, "--count"], {
    timeout: TIMEOUT_SECONDS * 1000,
  });

export async function retroCount(count: Count = countRuns): Promise<string> {
  try {
    const { stdout, stderr } = await count();
    return `${stdout}${stderr}`.trim();
  } catch (error) {
    const { killed, stderr, message } = error as Error & {
      killed?: boolean;
      stderr?: string;
    };
    const why = killed
      ? `it took over ${TIMEOUT_SECONDS} seconds`
      : stderr?.trim() || message;
    return `Couldn't count the Remote AFK runs waiting for a Retro: ${why}`;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  console.log(await retroCount());
