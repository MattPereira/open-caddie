import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { getSession } from "@/test/mocks/auth";
import { createFixtures } from "@/test/fixtures";
import { authedAction, authedFormAction } from "../server";

type UploadState = { error: string | null; actorId?: string; eventId?: number };

function signedInAs(id: string) {
  // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
  getSession.mockResolvedValue({ user: { id } });
}

describe("An authed action that requires the stored Player", () => {
  const fixtures = createFixtures();
  const whoAmI = authedAction(z.undefined(), (actor) => actor.id, {
    requireStoredPlayer: true,
  });

  it("runs for a session whose Player is stored", async () => {
    const player = await fixtures.player();
    signedInAs(player.id);

    expect(await whoAmI(undefined)).toBe(player.id);
  });

  it("refuses as signed out when the session's Player row is gone", async () => {
    signedInAs(randomUUID());

    expect(await whoAmI(undefined)).toEqual({
      ok: false,
      error: "You must be signed in.",
    });
  });

  it("trusts the session alone without the option", async () => {
    const id = randomUUID();
    signedInAs(id);

    expect(
      await authedAction(z.undefined(), (actor) => actor.id)(undefined),
    ).toBe(id);
  });
});

describe("An authed form action that requires the stored Player", () => {
  const fixtures = createFixtures();
  const upload = authedFormAction(
    z.number(),
    (actor, eventId): UploadState => ({
      error: null,
      actorId: actor.id,
      eventId,
    }),
    { refuse: ({ error }) => ({ error }), requireStoredPlayer: true },
  );

  it("runs for a session whose Player is stored", async () => {
    const player = await fixtures.player();
    signedInAs(player.id);

    expect(await upload(7, { error: null }, new FormData())).toEqual({
      error: null,
      actorId: player.id,
      eventId: 7,
    });
  });

  it("refuses as signed out when the session's Player row is gone", async () => {
    signedInAs(randomUUID());

    expect(await upload(7, { error: null }, new FormData())).toEqual({
      error: "You must be signed in.",
    });
  });
});
