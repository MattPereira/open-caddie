import { describe, expect, it } from "vitest";

import { errorDigest } from "../index";

describe("reading an error's digest", () => {
  it("returns the digest Next put on the error", () => {
    const error = Object.assign(new Error("render failed"), { digest: "123" });

    expect(errorDigest(error)).toBe("123");
  });

  it.each([
    ["an Error without one", new Error("render failed")],
    ["a digest that isn't a string", { digest: 123 }],
    ["a thrown string", "render failed"],
    ["a thrown null", null],
    ["a thrown undefined", undefined],
  ])("returns nothing for %s", (_, thrown) => {
    expect(errorDigest(thrown)).toBeUndefined();
  });
});
