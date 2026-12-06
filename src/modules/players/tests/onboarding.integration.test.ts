import { beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

const { del } = vi.hoisted(() => ({ del: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del }));

describe("Onboarding", () => {
  const fixtures = createFixtures();

  async function stored(id: string) {
    return required(await players.getPlayerById(id), "stored player");
  }

  beforeEach(async () => {
    del.mockReset();
  });

  describe("completeOnboarding", () => {
    async function onboard(firstName: string, lastName: string) {
      const player = await fixtures.player();
      const result = await players.completeOnboarding(player.id, {
        firstName,
        lastName,
      });
      return { player, result };
    }

    it("saves the name and a username slugged from it", async () => {
      const { player, result } = await onboard("Ann", "Lee");
      expect(result).toEqual({ ok: true, username: "ann-lee" });
      expect(await stored(player.id)).toMatchObject({
        firstName: "Ann",
        lastName: "Lee",
        name: "Ann Lee",
        username: "ann-lee",
      });
    });

    it("collapses spaces and punctuation into single dashes, none at the ends", async () => {
      const { result } = await onboard("Ann", "St. John!");
      expect(result).toEqual({ ok: true, username: "ann-st-john" });
    });

    it("appends a suffix when the username is taken", async () => {
      await onboard("Ann", "Lee");
      expect((await onboard("Ann", "Lee")).result).toEqual({
        ok: true,
        username: "ann-lee-2",
      });
    });

    it("caps a long username at 20 characters, suffix included", async () => {
      expect(
        (await onboard("Maximiliano", "De La Cruz Garcia")).result,
      ).toEqual({
        ok: true,
        username: "maximiliano-de-la-cr",
      });
      // The 18-character base ends in a dash, which is dropped before the suffix.
      expect(
        (await onboard("Maximiliano", "De La Cruz Garcia")).result,
      ).toEqual({
        ok: true,
        username: "maximiliano-de-la-2",
      });
    });

    it("gives up after ten taken usernames, saving nothing", async () => {
      const taken = [
        "ann-lee",
        ...Array.from({ length: 9 }, (_, i) => `ann-lee-${i + 2}`),
      ];
      await Promise.all(taken.map((username) => fixtures.player({ username })));

      const { player, result } = await onboard("Ann", "Lee");

      expect(result).toEqual({
        ok: false,
        error:
          "Couldn't generate a unique handle from your name. Try a slight variation.",
      });
      expect((await stored(player.id)).username).toBeNull();
    });

    it("throws a database error that isn't a taken username", async () => {
      const player = await fixtures.player();
      // Postgres refuses NUL bytes in text.
      await expect(
        players.completeOnboarding(player.id, {
          firstName: "Ann\u0000",
          lastName: "Lee",
        }),
      ).rejects.toThrow();
    });
  });
});
