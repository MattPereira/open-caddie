import { describe, expect, it } from "vitest";

import { readRole, readSignInFields } from "@/test/db/seed";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

describe("Platform Admin", () => {
  const fixtures = createFixtures();

  describe("who is a Platform Admin", () => {
    it("is true for a Platform Admin and false for anyone else", async () => {
      const admin = await fixtures.player({ platformAdmin: true });
      const player = await fixtures.player();
      expect(await players.hasPlatformAdminRole(admin.id)).toBe(true);
      expect(await players.hasPlatformAdminRole(player.id)).toBe(false);
      expect(await players.hasPlatformAdminRole(crypto.randomUUID())).toBe(
        false,
      );
    });

    it("refuses with the caller's error unless a Platform Admin", async () => {
      const admin = await fixtures.player({ platformAdmin: true });
      const player = await fixtures.player();
      expect(await players.requirePlatformAdmin(admin.id, "Nope.")).toEqual({
        ok: true,
      });
      expect(await players.requirePlatformAdmin(player.id, "Nope.")).toEqual({
        ok: false,
        error: "Nope.",
      });
    });
  });
  describe("createFirstPlatformAdmin", () => {
    const first = {
      email: "First.Admin@Example.com",
      firstName: "First",
      lastName: "Admin",
    };

    it("creates a Platform Admin when there is none", async () => {
      const result = await players.createFirstPlatformAdmin(first);
      if (!result.ok) throw new Error(result.error);

      expect(await players.hasPlatformAdminRole(result.id)).toBe(true);
      expect(await readRole(result.id)).toBe("admin");
      expect(await players.getPlayerById(result.id)).toMatchObject({
        firstName: "First",
        lastName: "Admin",
        username: null,
        image: null,
      });
      expect((await readSignInFields(result.id)).email).toBe(
        "first.admin@example.com",
      );
    });

    it("refuses an email a former Platform Admin still uses", async () => {
      const former = await players.createFirstPlatformAdmin(first);
      if (!former.ok) throw new Error(former.error);
      expect(
        await players.updatePlayer(former.id, {
          ...first,
          id: former.id,
          username: "",
          image: "",
          platformAdmin: false,
        }),
      ).toEqual({ ok: true });

      const result = await players.createFirstPlatformAdmin(first);
      expect(result).toEqual({
        ok: false,
        error: "That email is already in use.",
      });
    });

    it("refuses once a Platform Admin exists", async () => {
      await players.createFirstPlatformAdmin(first);
      expect(
        await players.createFirstPlatformAdmin({
          ...first,
          email: "second@example.com",
        }),
      ).toEqual({ ok: false, error: "A Platform Admin already exists." });
      expect((await players.getAllPlayers()).length).toBe(1);
    });

    it("lets only one of two concurrent calls through", async () => {
      const results = await Promise.all([
        players.createFirstPlatformAdmin(first),
        players.createFirstPlatformAdmin({ ...first, email: "b@example.com" }),
      ]);
      expect(results.filter((result) => result.ok)).toHaveLength(1);
    });
  });
});
