import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { readRole, readSignInFields } from "@/test/db/seed";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

const IMAGE = "https://abc.public.blob.vercel-storage.com/users/ann-lee/a.png";

type Editable = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  username?: string | null;
  image?: string | null;
  platformAdmin: boolean;
};

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe("Players", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;
  let player: Awaited<ReturnType<typeof fixtures.player>>;

  function input(overrides: Partial<players.PlayerCreateInput> = {}) {
    return {
      email: `new-${crypto.randomUUID()}@example.com`,
      firstName: "Ann",
      lastName: "Lee",
      username: "",
      image: "",
      platformAdmin: false,
      ...overrides,
    };
  }

  function editOf(
    target: Editable,
    overrides: Partial<players.PlayerUpdateInput> = {},
  ): players.PlayerUpdateInput {
    return {
      id: target.id,
      email: target.email ?? "",
      firstName: target.firstName ?? "",
      lastName: target.lastName ?? "",
      username: target.username ?? "",
      image: target.image ?? "",
      platformAdmin: target.platformAdmin,
      ...overrides,
    };
  }

  async function stored(id: string) {
    return required(await players.getPlayerById(id), "stored player");
  }

  async function created(result: players.PlayerCreateResult) {
    if (!result.ok) throw new Error(result.error);
    return {
      ...(await stored(result.id)),
      ...(await readSignInFields(result.id)),
      role: await readRole(result.id),
    };
  }

  async function setUsername(target: Editable, username: string) {
    expect(
      await players.updatePlayer(admin.id, editOf(target, { username })),
    ).toEqual({ ok: true });
  }

  beforeEach(async () => {
    admin = await fixtures.player({ platformAdmin: true });
    player = await fixtures.player();
  });

  describe("createPlayer", () => {
    it("creates a Player, cleaning up blank fields and the email", async () => {
      const email = `New-${crypto.randomUUID()}@Example.com`;
      const result = await players.createPlayer(
        admin.id,
        input({
          email: ` ${email} `,
          firstName: " Ann ",
          lastName: "  ",
          username: "  ",
          platformAdmin: true,
        }),
      );

      expect(result).toEqual({
        ok: true,
        id: expect.any(String),
        email: email.toLowerCase(),
      });
      expect(await created(result)).toMatchObject({
        email: email.toLowerCase(),
        firstName: "Ann",
        lastName: null,
        username: null,
        image: null,
        platformAdmin: true,
        role: "admin",
        name: "Ann",
      });
    });

    it("stores the full name, username and image", async () => {
      const values = input({ username: "ann-lee", image: IMAGE });
      const result = await players.createPlayer(admin.id, values);
      expect(result).toEqual({
        ok: true,
        id: expect.any(String),
        email: values.email,
      });
      expect(await created(result)).toMatchObject({
        name: "Ann Lee",
        username: "ann-lee",
        image: IMAGE,
        platformAdmin: false,
        role: "user",
      });
    });

    it("lets an ordinary Player create an ordinary Player", async () => {
      const values = input({ username: `ann-${crypto.randomUUID()}` });
      const result = await players.createPlayer(player.id, values);
      expect(await created(result)).toMatchObject({
        email: values.email,
        username: values.username,
        platformAdmin: false,
        role: "user",
      });
    });

    it("refuses an ordinary Player creating a Platform Admin", async () => {
      const values = input({ platformAdmin: true });
      const result = await players.createPlayer(player.id, values);
      expect(result).toEqual({
        ok: false,
        error: "Only Platform Admins can add Platform Admins.",
      });
      expect(await players.hasPlayerWithEmail(values.email)).toBe(false);
    });

    it("refuses a Player the store no longer has", async () => {
      const values = input();
      const result = await players.createPlayer(crypto.randomUUID(), values);
      expect(result).toEqual({ ok: false, error: "You must be signed in." });
      expect(await players.hasPlayerWithEmail(values.email)).toBe(false);
    });

    it("refuses an email already in use, ignoring case", async () => {
      const result = await players.createPlayer(
        admin.id,
        input({ email: required(player.email, "fixture email").toUpperCase() }),
      );
      expect(result).toEqual({
        ok: false,
        error: "That email is already in use.",
      });
    });

    it("numbers a username already in use", async () => {
      const taken = `t-${crypto.randomUUID().slice(0, 8)}`;
      await setUsername(player, taken);
      const second = await created(
        await players.createPlayer(admin.id, input({ username: taken })),
      );
      const third = await created(
        await players.createPlayer(admin.id, input({ username: taken })),
      );
      expect([second.username, third.username]).toEqual([
        `${taken}-2`,
        `${taken}-3`,
      ]);
    });

    it("refuses a username once its first ten numbers are in use", async () => {
      const taken = `t-${crypto.randomUUID().slice(0, 8)}`;
      for (const username of [
        taken,
        ...range(2, 10).map((n) => `${taken}-${n}`),
      ]) {
        expect(
          (
            await created(
              await players.createPlayer(admin.id, input({ username })),
            )
          ).username,
        ).toBe(username);
      }
      const values = input({ username: taken });
      expect(await players.createPlayer(admin.id, values)).toEqual({
        ok: false,
        error: "That username is already in use.",
      });
      expect(await players.hasPlayerWithEmail(values.email)).toBe(false);
    });

    it("refuses a username shaped like a draft photo folder", async () => {
      const values = input({ username: `draft-${crypto.randomUUID()}` });
      expect(await players.createPlayer(admin.id, values)).toEqual({
        ok: false,
        error: "That username is reserved.",
      });
      expect(
        await players.updatePlayer(
          player.id,
          editOf(player, { username: `draft-${crypto.randomUUID()}` }),
        ),
      ).toEqual({ ok: false, error: "That username is reserved." });
    });
  });

  describe("deletePlayer", () => {
    it("deletes a Player with no Rounds or Greenies", async () => {
      expect(await players.deletePlayer(admin.id, player.id)).toEqual({
        ok: true,
      });
      expect(await players.getPlayerById(player.id)).toBeNull();
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const other = await fixtures.player();
      expect(await players.deletePlayer(player.id, other.id)).toEqual({
        ok: false,
        error: "Only Platform Admins can delete Players.",
      });
      expect(await players.getPlayerById(other.id)).not.toBeNull();
    });

    it("refuses deleting yourself", async () => {
      expect(await players.deletePlayer(admin.id, admin.id)).toEqual({
        ok: false,
        error: "You cannot delete your own account.",
      });
      expect(await players.getPlayerById(admin.id)).not.toBeNull();
    });

    it("refuses a Player with Rounds, giving the count", async () => {
      const t = await fixtures.tournament();
      const { player: entrant } = await fixtures.tournamentPlayer(t);
      expect(await players.deletePlayer(admin.id, entrant.id)).toEqual({
        ok: false,
        error: "Cannot delete: player has 1 round(s).",
      });
      expect(await players.getPlayerById(entrant.id)).not.toBeNull();
    });
  });

  type Player = Awaited<ReturnType<typeof fixtures.player>>;

  async function round(player: Player) {
    const t = await fixtures.tournament();
    return (await fixtures.tournamentPlayer(t, player)).round;
  }

  describe("hasPlayerWithEmail", () => {
    it("finds a Player by stored email", async () => {
      const player = await fixtures.player();
      expect(await players.hasPlayerWithEmail(player.email ?? "")).toBe(true);
    });

    it("finds a Player whatever the case or surrounding space", async () => {
      const player = await fixtures.player();
      const email = required(player.email, "email");
      expect(
        await players.hasPlayerWithEmail(`  ${email.toUpperCase()} `),
      ).toBe(true);
    });

    it("is false for an unknown email", async () => {
      expect(
        await players.hasPlayerWithEmail(`nobody-${crypto.randomUUID()}@x.com`),
      ).toBe(false);
    });
  });

  describe("getPlayerById", () => {
    it("returns only the profile fields", async () => {
      const player = await fixtures.player({ username: "ann-lee" });
      expect(await players.getPlayerById(player.id)).toEqual({
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        username: "ann-lee",
        image: null,
        platformAdmin: false,
      });
    });
  });

  describe("getPlayerCount", () => {
    it("counts every Player getAllPlayers lists, with Rounds or without", async () => {
      await round(player);

      const listed = await players.getAllPlayers();

      expect(listed.length).toBeGreaterThanOrEqual(2);
      expect(await players.getPlayerCount()).toBe(listed.length);
    });
  });

  describe("getAllPlayers", () => {
    it("lists no Player's email", async () => {
      await fixtures.player();
      for (const listed of await players.getAllPlayers()) {
        expect(listed).not.toHaveProperty("email");
      }
    });

    it("orders by first name, last name, then Player id", async () => {
      const tied = [
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
        await fixtures.player({ firstName: "Aa", lastName: "Bb" }),
      ].map((p) => p.id);
      const first = await fixtures.player({ firstName: "Aa", lastName: "Aa" });

      const ids = (await players.getAllPlayers()).map((p) => p.id);

      expect(ids.slice(0, 4)).toEqual([first.id, ...tied.sort()]);
    });

    it("counts each Player's Rounds and Greenies, zero when none", async () => {
      const active = await fixtures.player();
      const idle = await fixtures.player();
      const first = await round(active);
      await round(active);
      await fixtures.scores(first.id, [{ hole: 3, strokes: 3, putts: 1 }]);
      await fixtures.greenie(first.id, 3, { feet: 4, inches: 0 });

      const all = await players.getAllPlayers();

      expect(all.find((p) => p.id === active.id)).toMatchObject({
        roundsCount: 2,
        greeniesCount: 1,
      });
      expect(all.find((p) => p.id === idle.id)).toMatchObject({
        roundsCount: 0,
        greeniesCount: 0,
      });
    });
  });
});
