import { describe, expect, it } from "vitest";

import { getAllPlayers } from "@/modules/players/server";
import { createFixtures } from "@/test/fixtures";
import { GET } from "./route";

describe("GET /api/stats", () => {
  const fixtures = createFixtures();

  it("returns only the Player count", async () => {
    expect(await (await GET()).json()).toEqual({ players: 0 });

    await fixtures.player({ isPlatformAdmin: true });
    await fixtures.player();
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      players: (await getAllPlayers()).length,
    });
  });

  it("lets the CDN cache the count for a day", async () => {
    const response = await GET();

    expect(response.headers.get("cache-control")).toBe(
      "public, s-maxage=86400, stale-while-revalidate=86400",
    );
  });
});
