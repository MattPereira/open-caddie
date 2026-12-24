import { getTableName } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { players } from "./schema";

describe("the players export (ADR 0007)", () => {
  it("is Better Auth's Postgres table, still named user", () => {
    expect(getTableName(players)).toBe("user");
  });
});
