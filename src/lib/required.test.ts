import { describe, expect, it } from "vitest";

import { required } from "./required";

describe("required", () => {
  it.each([0, "", false])("returns a falsy value that exists: %j", (value) => {
    expect(required(value, "a value")).toBe(value);
  });

  it.each([null, undefined])(
    "throws on %s, naming what was expected",
    (value) => {
      expect(() => required(value, "a course")).toThrow(
        new Error("Expected a course"),
      );
    },
  );
});
