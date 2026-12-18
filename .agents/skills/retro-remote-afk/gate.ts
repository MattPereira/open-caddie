#!/usr/bin/env node
import { rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { gh, listWaitingRuns, run } from "./runs.ts";

const MIN_WAITING_RUNS = 6;
const LOCK_HOURS = 3;

export type PagePr = { title: string; url: string };

export const openPagePr = (openPrs: PagePr[]): PagePr | undefined =>
  openPrs.find(({ title }) => /^Retro \d{4}-\d{2}-\d{2}(-\d+)?$/.test(title));

export type GateState = {
  lockTakenAt: Date | undefined;
  now: Date;
  pagePr: () => PagePr | undefined;
  waitingRuns: () => number;
};

const isLocked = (lockTakenAt: Date | undefined, now: Date): boolean =>
  lockTakenAt !== undefined &&
  now.getTime() - lockTakenAt.getTime() < LOCK_HOURS * 3_600_000;

export const decide = ({
  lockTakenAt,
  now,
  pagePr,
  waitingRuns,
}: GateState): { start: boolean; why: string } => {
  if (lockTakenAt && isLocked(lockTakenAt, now)) {
    return {
      start: false,
      why: `a Retro took the lock at ${lockTakenAt.toISOString()}`,
    };
  }
  const pr = pagePr();
  if (pr) {
    return { start: false, why: `the last Retro's page PR is open, ${pr.url}` };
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

const lockPath = (): string =>
  join(
    run("git", [
      "rev-parse",
      "--path-format=absolute",
      "--git-common-dir",
    ]).trim(),
    "retro-remote-afk.lock",
  );

const findOpenPagePr = (): PagePr | undefined =>
  openPagePr(
    JSON.parse(
      gh([
        "pr",
        "list",
        "-R",
        "MattPereira/home",
        "--state",
        "open",
        "--limit",
        "200",
        "--json",
        "title,url",
      ]),
    ) as PagePr[],
  );

const pullWiki = (): void => {
  run("git", [
    "-C",
    join(homedir(), "Code", "home"),
    "pull",
    "--rebase",
    "--autostash",
  ]);
};

const check = (): void => {
  const now = new Date();
  const { start, why } = decide({
    lockTakenAt: lockTime(lockPath()),
    now,
    pagePr: findOpenPagePr,
    waitingRuns: () => {
      pullWiki();
      return listWaitingRuns(now).length;
    },
  });
  console.log(`${start ? "Start" : "Skip"}: ${why}.`);
  process.exitCode = start ? 0 : 1;
};

const commands: Record<string, () => void> = {
  check,
  lock: () => {
    const pr = findOpenPagePr();
    if (pr) throw new Error(`The last Retro's page PR is open: ${pr.url}`);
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
