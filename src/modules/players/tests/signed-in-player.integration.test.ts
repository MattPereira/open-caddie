import { describe, expect, it, vi } from "vitest";

import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/auth", () => ({ auth }));

describe("The signed-in Player", () => {
  const fixtures = createFixtures();

  describe("getCurrentPlayer", () => {
    it("is the signed-in Player's stored row, or null when signed out", async () => {
      const player = await fixtures.player();
      // oxlint-disable-next-line local/player-domain-term -- Auth.js session shape
      auth.mockResolvedValue({ user: { id: player.id, firstName: "Stale" } });
      expect(await players.getCurrentPlayer()).toMatchObject({
        id: player.id,
        firstName: player.firstName,
      });

      auth.mockResolvedValue(null);
      expect(await players.getCurrentPlayer()).toBeNull();
    });
  });
});
