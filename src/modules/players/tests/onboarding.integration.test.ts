import { describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { readSignInFields } from "@/test/db/seed";
import { pgCode } from "@/lib/pg-errors";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

describe("Onboarding", () => {
  const fixtures = createFixtures();

  async function stored(id: string) {
    return required(await players.getPlayerById(id), "stored player");
  }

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
        username: "ann-lee",
      });
      expect((await readSignInFields(player.id)).name).toBe("Ann Lee");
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

    it("caps a long username at 20 characters, suffix included, dropping a dash left at the cut", async () => {
      expect(
        (await onboard("Maximiliano", "De La Cruz Garcia")).result,
      ).toEqual({
        ok: true,
        username: "maximiliano-de-la-cr",
      });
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

    it("throws a database error that isn't a taken username, such as a NUL byte Postgres refuses", async () => {
      const player = await fixtures.player();
      const thrown = await players
        .completeOnboarding(player.id, {
          firstName: "Ann\u0000",
          lastName: "Lee",
        })
        .catch((e: unknown) => e);
      expect(pgCode(thrown)).toBe("22021");
    });
  });
});
