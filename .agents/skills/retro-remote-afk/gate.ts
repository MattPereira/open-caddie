#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { gh, listWaitingRuns } from "./runs.ts";

const MIN_WAITING_RUNS = 6;
const LOCK_HOURS = 3;

export type GateState = {
  lockTakenAt: Date | undefined;
  now: Date;
  undecidedFindings: () => number[];
  waitingRuns: () => number;
};

const isLocked = (lockTakenAt: Date | undefined, now: Date): boolean =>
  lockTakenAt !== undefined &&
  now.getTime() - lockTakenAt.getTime() < LOCK_HOURS * 3_600_000;

export const decide = ({
  lockTakenAt,
  now,
  undecidedFindings,
  waitingRuns,
}: GateState): { start: boolean; why: string } => {
  if (lockTakenAt && isLocked(lockTakenAt, now)) {
    return {
      start: false,
      why: `a Retro took the lock at ${lockTakenAt.toISOString()}`,
    };
  }
  const findings = undecidedFindings();
  if (findings.length > 0) {
    return {
      start: false,
      why: `Finding(s) ${findings.map((n) => `#${n}`).join(", ")} wait for the human's decision`,
    };
  }
  const waiting = waitingRuns();
  return {
    start: waiting >= MIN_WAITING_RUNS,
    why: `${waiting} Remote AFK run(s) waiting, a Retro starts at ${MIN_WAITING_RUNS}`,
  };
};

export const lockTime = (path: string): Date | undefined =>
  statSync(path, { throwIfNoEntry: false })?.mtime;

export const takeLock = (path: string, now: Date): void => {
  const takenAt = lockTime(path);
  if (takenAt && isLocked(takenAt, now)) {
    throw new Error(
      `Another Retro took the lock at ${takenAt.toISOString()}: ${path}`,
    );
  }
  rmSync(path, { force: true });
  writeFileSync(path, "", { flag: "wx" });
};

const lockPath = (): string => {
  const result = spawnSync(
    "git",
    ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`git rev-parse failed:\n${result.stderr}`);
  }
  return join(result.stdout.trim(), "retro-remote-afk.lock");
};

const listUndecidedFindings = (): number[] =>
  (
    JSON.parse(
      gh([
        "issue",
        "list",
        "--state",
        "open",
        "--label",
        "retro-finding",
        "--label",
        "needs-triage",
        "--json",
        "number",
      ]),
    ) as { number: number }[]
  ).map(({ number }) => number);

const check = (): void => {
  const now = new Date();
  const { start, why } = decide({
    lockTakenAt: lockTime(lockPath()),
    now,
    undecidedFindings: listUndecidedFindings,
    waitingRuns: () => listWaitingRuns(now).length,
  });
  console.log(`${start ? "Start" : "Skip"}: ${why}.`);
  process.exitCode = start ? 0 : 1;
};

const commands: Record<string, () => void> = {
  check,
  lock: () => {
    const path = lockPath();
    takeLock(path, new Date());
    console.log(`Took the Retro lock: ${path}`);
  },
  unlock: () => {
    rmSync(lockPath(), { force: true });
    console.log("Released the Retro lock.");
  },
};

function main() {
  try {
    const args = process.argv.slice(2);
    const command = args.length === 1 ? commands[args[0]] : undefined;
    if (!command) throw new Error("Usage: gate.ts check|lock|unlock");
    command();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
