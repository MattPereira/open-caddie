import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { type GateState, decide, lockTime, takeLock } from "./gate";

const now = new Date("2026-12-18T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

const gate = (state: Partial<GateState> = {}) => ({
  lockTakenAt: undefined,
  now,
  undecidedFindings: vi.fn(() => [] as number[]),
  waitingRuns: vi.fn(() => 6),
  ...state,
});

describe("decide", () => {
  it("skips on a fresh lock without asking GitHub anything", () => {
    const state = gate({ lockTakenAt: hoursAgo(2.9) });
    expect(decide(state)).toEqual({
      start: false,
      why: "a Retro took the lock at 2026-12-18T09:06:00.000Z",
    });
    expect(state.undecidedFindings).not.toHaveBeenCalled();
    expect(state.waitingRuns).not.toHaveBeenCalled();
  });

  it("ignores a lock 3 hours old", () => {
    expect(decide(gate({ lockTakenAt: hoursAgo(3) })).start).toBe(true);
  });

  it("skips while a Finding waits, without counting runs", () => {
    const state = gate({ undecidedFindings: () => [12, 34] });
    expect(decide(state)).toEqual({
      start: false,
      why: "Finding(s) #12, #34 wait for the human's decision",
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
