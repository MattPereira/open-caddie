import { expect, it } from "vitest";

it.each([
  "AUTH_URL",
  "AUTH_SECRET",
  "DATABASE_URL",
  "TEST_DATABASE_URL",
  "DATABASE_DRIVER",
])("hides %s from unit tests", (name) => {
  expect(process.env[name]).toBeUndefined();
});
