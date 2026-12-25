import { expect, it } from "vitest";

import { ordinal } from "./ordinal";

it.each([
  [1, "1st"],
  [2, "2nd"],
  [3, "3rd"],
  [4, "4th"],
  [11, "11th"],
  [12, "12th"],
  [13, "13th"],
  [21, "21st"],
])("writes %i as %s", (value, text) => {
  expect(ordinal(value)).toBe(text);
});
