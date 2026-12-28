import { beforeEach, describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import { del } from "@/test/mocks/blob";
import * as players from "../server";
import {
  type EditablePlayer,
  editOf,
  newPlayerInput,
  storedPlayer,
} from "./player-inputs";

const BLOB = "https://abc.public.blob.vercel-storage.com";
const REFUSED = {
  ok: false,
  error: "That photo can't be used. Upload a new one.",
};

const photoIn = (folder: string) =>
  `${BLOB}/users/${folder}/image-${crypto.randomUUID()}.webp`;
const draftPhoto = () => photoIn(`draft-${crypto.randomUUID()}`);

describe("Player photo", () => {
  const fixtures = createFixtures();
  type FixturePlayer = Awaited<ReturnType<typeof fixtures.player>>;
  let admin: FixturePlayer;
  let player: FixturePlayer;
  let other: FixturePlayer;

  beforeEach(async () => {
    admin = await fixtures.player({ platformAdmin: true });
    player = await fixtures.player();
    other = await fixtures.player();
  });

  function savePhoto(
    actor: FixturePlayer,
    target: FixturePlayer,
    image: string,
  ) {
    return players.updatePlayer(actor.id, editOf(target, { image }));
  }

  function createWithPhoto(actor: FixturePlayer, image: string) {
    return players.createPlayer(actor.id, newPlayerInput({ image }));
  }

  async function changeUsername(target: EditablePlayer, username: string) {
    expect(
      await players.updatePlayer(target.id, editOf(target, { username })),
    ).toEqual({ ok: true });
  }

  async function storedPhoto(id: string) {
    return (await storedPlayer(id)).image;
  }

  const notTheirs: [string, () => string][] = [
    ["another Player's photo", () => photoIn(other.id)],
    ["a Course photo", () => `${BLOB}/courses/pebble-beach/a.webp`],
    [
      "a Round scorecard",
      () => `${BLOB}/round-scorecards/pebble-beach/${player.id}/a.webp`,
    ],
    [
      "an image outside Blob",
      () => `https://example.com/users/${player.id}/a.webp`,
    ],
    [
      "a Blob lookalike host",
      () =>
        `https://example.com/x.public.blob.vercel-storage.com/users/${player.id}/a.webp`,
    ],
    ["another spelling of a photo's URL", () => `${photoIn(player.id)}?x=1`],
    [
      "an encoded spelling of a photo's URL",
      () => photoIn(player.id).replace("image-", "%69mage-"),
    ],
    [
      "a photo not over https",
      () => photoIn(player.id).replace("https", "http"),
    ],
    ["a URL that only contains a photo's", () => `x${photoIn(player.id)}`],
  ];

  it.each(notTheirs)(
    "refuses a Player saving %s, deleting nothing",
    async (_, imageUrl) => {
      const own = photoIn(player.id);
      await players.storePlayerPhotoUnchecked(player.id, own);

      expect(await savePhoto(player, player, imageUrl())).toEqual(REFUSED);

      expect(await storedPhoto(player.id)).toBe(own);
      expect(del).not.toHaveBeenCalled();
    },
  );

  it.each(notTheirs)("refuses a new Player with %s", async (_, imageUrl) => {
    expect(await createWithPhoto(player, imageUrl())).toEqual(REFUSED);
  });

  it("refuses a Platform Admin setting a Course photo", async () => {
    const coursePhoto = `${BLOB}/courses/pebble-beach/a.webp`;
    expect(await savePhoto(admin, player, coursePhoto)).toEqual(REFUSED);
    expect(await createWithPhoto(admin, coursePhoto)).toEqual(REFUSED);
  });

  it("creates a Player with a photo from a draft folder", async () => {
    const image = draftPhoto();
    const created = await createWithPhoto(player, image);
    if (!created.ok) throw new Error(created.error);
    expect(await storedPhoto(created.id)).toBe(image);
  });

  it("deletes a Player's old photo when they replace or remove it", async () => {
    const first = photoIn(player.id);
    const second = photoIn(player.id);
    expect(await savePhoto(player, player, first)).toEqual({ ok: true });

    expect(await savePhoto(player, player, first)).toEqual({ ok: true });
    expect(del).not.toHaveBeenCalled();

    expect(await savePhoto(player, player, second)).toEqual({ ok: true });
    expect(del).toHaveBeenCalledExactlyOnceWith(first);

    expect(await savePhoto(player, player, "")).toEqual({ ok: true });
    expect(del).toHaveBeenLastCalledWith(second);
    expect(await storedPhoto(player.id)).toBeNull();
  });

  it("keeps an unchanged photo from outside the Player folders, and doesn't delete it once replaced", async () => {
    const coursePhoto = `${BLOB}/courses/pebble-beach/a.webp`;
    await players.storePlayerPhotoUnchecked(player.id, coursePhoto);
    expect(await savePhoto(player, player, coursePhoto)).toEqual({ ok: true });

    const own = photoIn(player.id);
    expect(await savePhoto(player, player, own)).toEqual({ ok: true });

    expect(await storedPhoto(player.id)).toBe(own);
    expect(del).not.toHaveBeenCalled();
  });

  it("deletes a photo two Players show only once neither does", async () => {
    const shared = draftPhoto();
    await players.storePlayerPhotoUnchecked(other.id, shared);
    expect(await savePhoto(player, player, shared)).toEqual({ ok: true });

    expect(await savePhoto(player, player, "")).toEqual({ ok: true });
    expect(del).not.toHaveBeenCalled();

    expect(await savePhoto(other, other, "")).toEqual({ ok: true });
    expect(del).toHaveBeenCalledExactlyOnceWith(shared);
  });

  it("doesn't delete a photo another Player shows from a different Blob host", async () => {
    const shown = draftPhoto();
    await players.storePlayerPhotoUnchecked(other.id, shown);
    const sameFile = shown.replace("//abc.", "//def.");
    expect(await savePhoto(player, player, sameFile)).toEqual({ ok: true });

    expect(await savePhoto(player, player, "")).toEqual({ ok: true });
    expect(del).not.toHaveBeenCalled();
  });

  it("lets a Platform Admin set and replace another Player's photo", async () => {
    const first = photoIn(player.id);
    const second = photoIn(player.id);
    expect(await savePhoto(admin, player, first)).toEqual({ ok: true });
    expect(await savePhoto(admin, player, second)).toEqual({ ok: true });
    expect(await storedPhoto(player.id)).toBe(second);
    expect(del).toHaveBeenCalledExactlyOnceWith(first);
  });

  it("refuses a Player whose username is another Player's id saving that Player's photo", async () => {
    const theirs = photoIn(other.id);
    await players.storePlayerPhotoUnchecked(other.id, theirs);
    await changeUsername(player, other.id);

    expect(
      await players.updatePlayer(
        player.id,
        editOf(player, { username: other.id, image: theirs }),
      ),
    ).toEqual(REFUSED);
    expect(await storedPhoto(player.id)).toBeNull();
  });

  it("refuses a Player who takes another Player's old username a photo that Player still shows", async () => {
    const username = `had-${crypto.randomUUID()}`;
    const theirs = photoIn(username);
    await changeUsername(other, username);
    await players.storePlayerPhotoUnchecked(other.id, theirs);
    await changeUsername(
      { ...other, image: theirs },
      `new-${crypto.randomUUID()}`,
    );
    await changeUsername(player, username);

    expect(
      await players.updatePlayer(
        player.id,
        editOf(player, { username, image: theirs }),
      ),
    ).toEqual(REFUSED);
    expect(await storedPhoto(player.id)).toBeNull();
    expect(await storedPhoto(other.id)).toBe(theirs);
  });

  it("lets a Player keep, then replace, a photo stored under their username", async () => {
    const username = `mine-${crypto.randomUUID()}`;
    const old = photoIn(username);
    await changeUsername(player, username);
    await players.storePlayerPhotoUnchecked(player.id, old);
    const me = { ...player, username };

    expect(await savePhoto(player, me, old)).toEqual({ ok: true });
    expect(await storedPhoto(player.id)).toBe(old);
    expect(del).not.toHaveBeenCalled();

    const replacement = photoIn(player.id);
    expect(await savePhoto(player, me, replacement)).toEqual({ ok: true });
    expect(await storedPhoto(player.id)).toBe(replacement);
    expect(del).toHaveBeenCalledExactlyOnceWith(old);
  });
});
