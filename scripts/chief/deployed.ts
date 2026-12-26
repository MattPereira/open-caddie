#!/usr/bin/env node
import { execFile } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { retroCount } from "./retro-count.ts";

interface Deploy {
  readStates(): Promise<string[]>;
  sleep(): Promise<void>;
  now(): number;
}

const GIVE_UP_AFTER_MINUTES = 10;
const POLL_SECONDS = 10;
const GH_TIMEOUT_MS = 30_000;
const FINAL_STATES = ["success", "failure", "error"];

export async function watchDeploy(
  sha: string,
  { readStates, sleep, now }: Deploy,
): Promise<{ finished: boolean; line: string }> {
  const giveUpAt = now() + GIVE_UP_AFTER_MINUTES * 60_000;
  let last = "";
  for (let isFirst = true; isFirst || now() < giveUpAt; isFirst = false) {
    if (!isFirst) await sleep();
    try {
      const states = await readStates();
      const final = states.find((state) => FINAL_STATES.includes(state));
      if (final) return { finished: true, line: `deploy ${sha} ${final}` };
      last = states[0] ?? "no Production deployment";
    } catch (error) {
      last = (error as Error).message;
    }
  }
  return {
    finished: false,
    line: `deploy ${sha} not finished after ${GIVE_UP_AFTER_MINUTES} minutes: ${last}`,
  };
}

const exec = promisify(execFile);

async function ghLines(path: string, jq: string): Promise<string[]> {
  const { stdout } = await exec("gh", ["api", path, "--jq", jq], {
    timeout: GH_TIMEOUT_MS,
  });
  return stdout.split("\n").filter(Boolean);
}

async function readStates(sha: string): Promise<string[]> {
  const deployments = "repos/{owner}/{repo}/deployments";
  const [id] = await ghLines(
    `${deployments}?environment=Production&sha=${sha}`,
    ".[0].id // empty",
  );
  return id ? ghLines(`${deployments}/${id}/statuses`, ".[].state") : [];
}

async function main() {
  const [sha, ...extra] = process.argv.slice(2);
  if (extra.length > 0 || !/^[0-9a-f]{40}$/.test(sha ?? ""))
    throw new Error("Usage: pnpm chief:deployed <full commit sha>");
  const { finished, line } = await watchDeploy(sha, {
    readStates: () => readStates(sha),
    sleep: () => delay(POLL_SECONDS * 1000),
    now: Date.now,
  });
  console.log(line);
  console.log(await retroCount());
  if (!finished) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  await main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
