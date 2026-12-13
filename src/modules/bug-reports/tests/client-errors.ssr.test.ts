// @vitest-environment node
import { expect, it } from "vitest";

import { startCapturingClientErrors } from "../client";

it("does nothing when the capturing client component renders on the server", () => {
  expect(() => startCapturingClientErrors()).not.toThrow();
});
