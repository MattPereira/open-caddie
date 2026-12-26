import { describe, expect, it } from "vitest";

import { pgCode, pgConstraint } from "./pg-errors";

describe("pgCode", () => {
  it("reads a bare driver error's code", () => {
    expect(pgCode({ code: "23505" })).toBe("23505");
  });

  it("prefers the code of a wrapped driver error", () => {
    expect(pgCode({ code: "wrapper", cause: { code: "23503" } })).toBe("23503");
  });

  it("falls back to the outer code when the cause has none", () => {
    expect(pgCode({ code: "23505", cause: {} })).toBe("23505");
  });

  it.each([null, undefined, new Error("boom")])(
    "has no code for %s",
    (error) => {
      expect(pgCode(error)).toBeUndefined();
    },
  );
});

describe("pgConstraint", () => {
  it("reads a bare driver error's constraint", () => {
    expect(pgConstraint({ constraint: "rounds_has_event_check" })).toBe(
      "rounds_has_event_check",
    );
  });

  it("prefers the constraint of a wrapped driver error", () => {
    expect(
      pgConstraint({
        constraint: "wrapper",
        cause: { constraint: "rounds_single_event_check" },
      }),
    ).toBe("rounds_single_event_check");
  });

  it("falls back to the outer constraint when the cause has none", () => {
    expect(
      pgConstraint({ constraint: "rounds_has_event_check", cause: {} }),
    ).toBe("rounds_has_event_check");
  });

  it.each([null, undefined, new Error("boom")])(
    "has no constraint for %s",
    (error) => {
      expect(pgConstraint(error)).toBeUndefined();
    },
  );
});
