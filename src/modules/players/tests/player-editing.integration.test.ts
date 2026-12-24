import { beforeEach, describe, expect, it } from "vitest";

import { required } from "@/lib/required";
import { markEmailVerified, readRole, readSignInFields } from "@/test/db/seed";
import { del } from "@/test/mocks/blob";
import { createFixtures } from "@/test/fixtures";
import * as players from "../server";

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

describe("Player editing", () => {
  const fixtures = createFixtures();
  let admin: Awaited<ReturnType<typeof fixtures.player>>;
  let player: Awaited<ReturnType<typeof fixtures.player>>;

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

  async function setUsername(target: Editable, username: string) {
    expect(
      await players.updatePlayer(admin.id, editOf(target, { username })),
    ).toEqual({ ok: true });
  }

  beforeEach(async () => {
    admin = await fixtures.player({ isPlatformAdmin: true });
    player = await fixtures.player();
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
      });
      expect((await readSignInFields(player.id)).name).toBe("New Name");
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
      expect(await readRole(player.id)).toBe("user");
    });

    it("lets a Platform Admin edit anyone and grant or remove Platform Admin", async () => {
      expect(
        await players.updatePlayer(
          admin.id,
          editOf(player, { isPlatformAdmin: true }),
        ),
      ).toEqual({ ok: true });
      expect((await stored(player.id)).isPlatformAdmin).toBe(true);
      expect(await readRole(player.id)).toBe("admin");
      expect(
        await players.updatePlayer(
          admin.id,
          editOf(player, { isPlatformAdmin: false }),
        ),
      ).toEqual({ ok: true });
      expect((await stored(player.id)).isPlatformAdmin).toBe(false);
      expect(await readRole(player.id)).toBe("user");
    });

    it("clears email verification only when the email changes", async () => {
      await markEmailVerified(player.id);

      await players.updatePlayer(
        player.id,
        editOf(player, {
          email: required(player.email, "fixture email").toUpperCase(),
        }),
      );
      expect((await readSignInFields(player.id)).isEmailVerified).toBe(true);

      const email = `changed-${crypto.randomUUID()}@example.com`;
      await players.updatePlayer(player.id, editOf(player, { email }));
      expect(await readSignInFields(player.id)).toMatchObject({
        email,
        isEmailVerified: false,
      });
    });

    it("refuses an email or username another Player uses, but keeps their own username", async () => {
      const other = await fixtures.player();
      const otherUsername = `other-${crypto.randomUUID()}`;
      await setUsername(other, otherUsername);
      await setUsername(player, `mine-${crypto.randomUUID()}`);
      const me = { ...player, ...(await stored(player.id)) };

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
      const me = { ...player, ...(await stored(player.id)) };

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
});
