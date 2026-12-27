import { expect, it } from "vitest";

import { formatPosition } from "./position";

it("writes a shared position with a T", () => {
  expect(formatPosition({ position: 3, tied: true })).toBe("T3");
});

it("writes a position held alone as the bare number", () => {
  expect(formatPosition({ position: 5, tied: false })).toBe("5");
});
