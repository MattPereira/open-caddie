import { describe, expect, it } from "vitest";

import { parseTestRunId, testRunLogLine } from "./test-run-log";

const id = "0123456789abcdef0123456789abcdef";

describe("test run log line", () => {
  it("reads back the run id it was written with", () => {
    expect(parseTestRunId(testRunLogLine(id))).toBe(id);
  });

  it("finds the run id amid other output on the line", () => {
    expect(parseTestRunId(`stdout | ${testRunLogLine(id)}\r`)).toBe(id);
  });

  it("names the cleanup command", () => {
    expect(testRunLogLine(id)).toContain(`pnpm test:db:cleanup ${id}`);
  });

  it.each(["", "[db] Test run undefined", "[db] Test run 0123"])(
    "finds no run id in %j",
    (line) => {
      expect(parseTestRunId(line)).toBeUndefined();
    },
  );
});
