import { beforeEach, describe, expect, it } from "vitest";

import { getSession } from "@/test/mocks/auth";
import { createFixtures, type FixturePlayer } from "@/test/fixtures";
import * as players from "../server";

describe("Edit access", () => {
  const fixtures = createFixtures();
  let player: FixturePlayer;

  function signInAs(id: string) {
    // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
    getSession.mockResolvedValue({ user: { id } });
  }

  beforeEach(async () => {
    player = await fixtures.player({ username: "ann-lee" });
  });

  it("gives a Player their own fields, including email", async () => {
    signInAs(player.id);
    expect(await players.getEditablePlayer(player.id)).toEqual({
      id: player.id,
      email: player.email,
      firstName: player.firstName,
      lastName: player.lastName,
      username: "ann-lee",
      image: null,
      isPlatformAdmin: false,
    });
  });

  it("gives a Platform Admin another Player's fields", async () => {
    const admin = await fixtures.player({ isPlatformAdmin: true });
    signInAs(admin.id);
    expect(await players.getEditablePlayer(player.id)).toMatchObject({
      id: player.id,
      email: player.email,
    });
  });

  it("gives another Player nothing, whatever their session claims", async () => {
    const other = await fixtures.player();
    getSession.mockResolvedValue({
      // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
      user: { id: other.id, isPlatformAdmin: true },
    });
    expect(await players.getEditablePlayer(player.id)).toBeNull();
  });

  it("gives a signed-out visitor nothing", async () => {
    getSession.mockResolvedValue(null);
    expect(await players.getEditablePlayer(player.id)).toBeNull();
  });

  it("gives a Platform Admin nothing for a Player who doesn't exist", async () => {
    const admin = await fixtures.player({ isPlatformAdmin: true });
    signInAs(admin.id);
    expect(await players.getEditablePlayer(crypto.randomUUID())).toBeNull();
  });
});
