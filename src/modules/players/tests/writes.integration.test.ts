import { beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { markEmailVerified } from "@/test/db/seed";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

const { del } = vi.hoisted(() => ({ del: vi.fn() }));
vi.mock("@vercel/blob", () => ({ del }));

const BLOB = "https://abc.public.blob.vercel-storage.com";

type Editable = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  username?: string | null;
  image?: string | null;
  isPlatformAdmin: boolean;
};

describe("Player writes", () => {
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
      isPlatformAdmin: false,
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
      isPlatformAdmin: target.isPlatformAdmin,
      ...overrides,
    };
  }

  async function stored(id: string) {
    return required(await players.getPlayerById(id), "stored player");
  }

  async function created(result: players.PlayerCreateResult) {
    if (!result.ok) throw new Error(result.error);
    return stored(result.id);
  }

  async function setUsername(target: Editable, username: string) {
    expect(
      await players.updatePlayer(admin.id, editOf(target, { username })),
    ).toEqual({ ok: true });
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
    player = await fixtures.player();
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
      for (let i = 0; i < 10; i++) {
        expect((await onboard("Ann", "Lee")).result).toMatchObject({
          ok: true,
        });
      }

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
          isPlatformAdmin: true,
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
        isPlatformAdmin: true,
        name: "Ann",
      });
    });

    it("stores the full name, username and image", async () => {
      const values = input({ username: "ann-lee", image: `${BLOB}/a.png` });
      const result = await players.createPlayer(admin.id, values);
      expect(result).toEqual({
        ok: true,
        id: expect.any(String),
        email: values.email,
      });
      expect(await created(result)).toMatchObject({
        name: "Ann Lee",
        username: "ann-lee",
        image: `${BLOB}/a.png`,
        isPlatformAdmin: false,
      });
    });

    it("refuses a Player who isn't a Platform Admin", async () => {
      const values = input();
      const result = await players.createPlayer(player.id, values);
      expect(result).toEqual({
        ok: false,
        error: "Only Platform Admins can add Players.",
      });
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

    it("refuses a username already in use", async () => {
      const taken = `taken-${crypto.randomUUID()}`;
      await setUsername(player, taken);
      const result = await players.createPlayer(
        admin.id,
        input({ username: taken }),
      );
      expect(result).toEqual({
        ok: false,
        error: "That username is already in use.",
      });
    });
  });

  describe("updatePlayer", () => {
    it("lets a Player edit their own profile", async () => {
      const result = await players.updatePlayer(
        player.id,
        editOf(player, {
          firstName: "New",
          lastName: "Name",
          username: "newname",
        }),
      );
      expect(result).toEqual({ ok: true });
      expect(await stored(player.id)).toMatchObject({
        firstName: "New",
        lastName: "Name",
        username: "newname",
        name: "New Name",
      });
    });

    it("refuses a Player editing someone else", async () => {
      const other = await fixtures.player();
      const result = await players.updatePlayer(
        player.id,
        editOf(other, { firstName: "Hacked" }),
      );
      expect(result).toEqual({
        ok: false,
        error: "You can only edit your own profile.",
      });
      expect((await stored(other.id)).firstName).toBe(other.firstName);
    });

    it("ignores a non-admin's Platform Admin value", async () => {
      const result = await players.updatePlayer(
        player.id,
        editOf(player, { isPlatformAdmin: true }),
      );
      expect(result).toEqual({ ok: true });
      expect((await stored(player.id)).isPlatformAdmin).toBe(false);
    });

    it("lets a Platform Admin edit anyone and grant or remove Platform Admin", async () => {
      expect(
        await players.updatePlayer(
          admin.id,
          editOf(player, { isPlatformAdmin: true }),
        ),
      ).toEqual({ ok: true });
      expect((await stored(player.id)).isPlatformAdmin).toBe(true);
      expect(
        await players.updatePlayer(
          admin.id,
          editOf(player, { isPlatformAdmin: false }),
        ),
      ).toEqual({ ok: true });
      expect((await stored(player.id)).isPlatformAdmin).toBe(false);
    });

    it("clears email verification only when the email changes", async () => {
      const verified = new Date("2026-01-01T00:00:00.000Z");
      await markEmailVerified(player.id, verified);

      await players.updatePlayer(
        player.id,
        editOf(player, {
          email: required(player.email, "fixture email").toUpperCase(),
        }),
      );
      expect((await stored(player.id)).emailVerified).toEqual(verified);

      const email = `changed-${crypto.randomUUID()}@example.com`;
      await players.updatePlayer(player.id, editOf(player, { email }));
      expect(await stored(player.id)).toMatchObject({
        email,
        emailVerified: null,
      });
    });

    it("refuses an email or username another Player uses, but keeps their own username", async () => {
      const other = await fixtures.player();
      const otherUsername = `other-${crypto.randomUUID()}`;
      await setUsername(other, otherUsername);
      await setUsername(player, `mine-${crypto.randomUUID()}`);
      const me = await stored(player.id);

      expect(
        await players.updatePlayer(
          player.id,
          editOf(me, { email: required(other.email, "fixture email") }),
        ),
      ).toEqual({
        ok: false,
        error: "That email is already in use.",
      });
      expect(
        await players.updatePlayer(
          player.id,
          editOf(me, { username: otherUsername }),
        ),
      ).toEqual({
        ok: false,
        error: "That username is already in use.",
      });
      expect(await players.updatePlayer(player.id, editOf(me))).toEqual({
        ok: true,
      });
    });

    it("refuses a Player who doesn't exist", async () => {
      const missing = { ...player, id: crypto.randomUUID() };
      expect(await players.updatePlayer(admin.id, editOf(missing))).toEqual({
        ok: false,
        error: "Player not found.",
      });
    });

    it("deletes the old image when it's replaced or removed", async () => {
      expect(
        await players.updatePlayer(
          player.id,
          editOf(player, { image: `${BLOB}/old.png` }),
        ),
      ).toEqual({ ok: true });
      del.mockReset();
      const me = await stored(player.id);

      await players.updatePlayer(player.id, editOf(me));
      expect(del).not.toHaveBeenCalled();

      await players.updatePlayer(
        player.id,
        editOf(me, { image: `${BLOB}/new.png` }),
      );
      expect(del).toHaveBeenCalledWith(`${BLOB}/old.png`);

      await players.updatePlayer(player.id, editOf(me, { image: "" }));
      expect(del).toHaveBeenLastCalledWith(`${BLOB}/new.png`);
      expect((await stored(player.id)).image).toBeNull();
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

    expect(await players.isPlatformAdmin(result.id)).toBe(true);
    expect(await players.getPlayerById(result.id)).toMatchObject({
      email: "first.admin@example.com",
      firstName: "First",
      lastName: "Admin",
      username: null,
      image: null,
    });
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
        isPlatformAdmin: false,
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
