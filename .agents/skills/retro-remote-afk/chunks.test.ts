import { describe, expect, it } from "vitest";

import { chunks } from "./chunks.ts";

describe("chunks", () => {
  it("splits a list into runs of the size, the last one shorter", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("gives nothing for an empty list", () => {
    expect(chunks([], 20)).toEqual([]);
  });
});
