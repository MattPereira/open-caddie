import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { type GateState, decide, lockTime, openPagePr, takeLock } from "./gate";

const now = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

const pagePr = {
  title: "Retro 2026-12-18",
  url: "https://github.com/MattPereira/home/pull/40",
};

const gate = (state: Partial<GateState> = {}) => ({
  lockTakenAt: undefined,
  now,
  pagePr: vi.fn(() => undefined),
  waitingRuns: vi.fn(() => 6),
  ...state,
});

describe("openPagePr", () => {
  it.each(["Retro 2026-12-18", "Retro 2026-12-18-2"])("finds %s", (title) => {
    const other = { title: "Fix a typo", url: "other" };
    expect(openPagePr([other, { ...pagePr, title }])?.url).toBe(pagePr.url);
  });

  it.each([
    "Retro notes",
    "Add Retro 2026-12-18",
    "Retro 2026-12-18 follow-up",
    "retro 2026-12-18",
  ])("ignores %s", (title) => {
    expect(openPagePr([{ ...pagePr, title }])).toBeUndefined();
  });
});

describe("decide", () => {
  it("skips on a fresh lock without asking GitHub anything", () => {
    const state = gate({ lockTakenAt: hoursAgo(2.9) });
    expect(decide(state)).toEqual({
      start: false,
      why: "a Retro took the lock at 2026-12-18T09:06:00.000Z",
    });
    expect(state.pagePr).not.toHaveBeenCalled();
    expect(state.waitingRuns).not.toHaveBeenCalled();
  });

  it("ignores a lock 3 hours old", () => {
    expect(decide(gate({ lockTakenAt: hoursAgo(3) })).start).toBe(true);
  });

  it("skips while a page PR is open, without counting runs", () => {
    const state = gate({ pagePr: () => pagePr });
    expect(decide(state)).toEqual({
      start: false,
      why: "the last Retro's page PR is open, https://github.com/MattPereira/home/pull/40",
    });
    expect(state.waitingRuns).not.toHaveBeenCalled();
  });

  it.each([
    [5, false],
    [6, true],
  ])("with %i runs waiting, start is %s", (runs, start) => {
    expect(decide(gate({ waitingRuns: () => runs }))).toEqual({
      start,
      why: `${runs} Remote AFK run(s) waiting, a Retro starts at 6`,
    });
  });

  it("passes on a failed count", () => {
    const waitingRuns = () => {
      throw new Error("gh failed");
    };
    expect(() => decide(gate({ waitingRuns }))).toThrow("gh failed");
  });
});

describe("takeLock", () => {
  const tempLock = () => {
    const dir = mkdtempSync(join(tmpdir(), "retro-lock-"));
    onTestFinished(() => rmSync(dir, { recursive: true }));
    return join(dir, "retro.lock");
  };

  it("creates the lock", () => {
    const path = tempLock();
    expect(lockTime(path)).toBeUndefined();
    takeLock(path, now);
    expect(existsSync(path)).toBe(true);
  });

  it("refuses a fresh lock and leaves it as it was", () => {
    const path = tempLock();
    writeFileSync(path, "");
    utimesSync(path, hoursAgo(1), hoursAgo(1));
    expect(() => takeLock(path, now)).toThrow("Another Retro took the lock");
    expect(lockTime(path)).toEqual(hoursAgo(1));
  });

  it("replaces a stale lock with a new one", () => {
    const path = tempLock();
    writeFileSync(path, "");
    utimesSync(path, hoursAgo(4), hoursAgo(4));
    takeLock(path, now);
    expect(lockTime(path)?.getTime()).toBeGreaterThan(hoursAgo(4).getTime());
  });
});
