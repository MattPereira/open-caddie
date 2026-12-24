import { describe, expect, it } from "vitest";

import { getSession } from "@/test/mocks/auth";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

describe("The signed-in Player", () => {
  const fixtures = createFixtures();

  describe("getCurrentPlayer", () => {
    it("is the signed-in Player's stored row, or null when signed out", async () => {
      const player = await fixtures.player();
      getSession.mockResolvedValue({
        // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
        user: { id: player.id, firstName: "Stale" },
      });
      expect(await players.getCurrentPlayer()).toMatchObject({
        id: player.id,
        firstName: player.firstName,
      });

      getSession.mockResolvedValue(null);
      expect(await players.getCurrentPlayer()).toBeNull();
    });
  });
});
