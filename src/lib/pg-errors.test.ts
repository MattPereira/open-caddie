import { describe, expect, it } from "vitest";

import { pgCode } from "./pg-errors";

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
