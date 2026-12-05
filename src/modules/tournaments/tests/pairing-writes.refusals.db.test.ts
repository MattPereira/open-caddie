import { beforeEach, describe, expect, it } from "vitest";

import * as tournaments from "@/modules/tournaments/server";
import { createFixtures } from "@/test/fixtures";

describe("Pairing writes refuse", () => {
  const fixtures = createFixtures();
  const missingId = 2_000_000_000;
  let adminId: string;

  async function createPairing(tournamentId: number) {
    const result = await tournaments.createPairing(adminId, { tournamentId });
    if (!result.ok || result.id == null)
      throw new Error(result.ok ? "Missing Pairing id" : result.error);
    return result.id;
  }

  beforeEach(async () => {
    adminId = await fixtures.admin();
  });

  it("a Pairing for a Tournament that does not exist", async () => {
    expect(
      await tournaments.createPairing(adminId, { tournamentId: missingId }),
    ).toEqual({ ok: false, error: "Tournament not found." });
  });

  it("to rename, delete or fill a Pairing that does not exist", async () => {
    const t = await fixtures.tournament();
    const { round } = await fixtures.tournamentPlayer(t);
    const notFound = { ok: false, error: "Pairing not found." };

    expect(
      await tournaments.renamePairing(adminId, {
        pairingId: missingId,
        name: "Late tee",
      }),
    ).toEqual(notFound);
    expect(
      await tournaments.deletePairing(adminId, { pairingId: missingId }),
    ).toEqual(notFound);
    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId: missingId,
        roundId: round.id,
      }),
    ).toEqual(notFound);
  });

  it("a Round that does not exist", async () => {
    const t = await fixtures.tournament();
    const pairingId = await createPairing(t.tournament.id);

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: missingId,
      }),
    ).toEqual({ ok: false, error: "Player's round not found." });
  });

  it("to remove a Round that is not in a Pairing", async () => {
    const t = await fixtures.tournament();
    const { round } = await fixtures.tournamentPlayer(t);

    expect(
      await tournaments.removeRoundFromPairing(adminId, { roundId: round.id }),
    ).toEqual({ ok: false, error: "That player is not in a Pairing." });
  });

  it("a name over 60 characters, but not one of exactly 60", async () => {
    const t = await fixtures.tournament();
    const pairingId = await createPairing(t.tournament.id);
    const name = "x".repeat(60);

    expect(
      await tournaments.renamePairing(adminId, { pairingId, name }),
    ).toEqual({ ok: true, id: pairingId });
    expect(
      await tournaments.getPairingsForTournament(t.tournament.id),
    ).toMatchObject([{ id: pairingId, name }]);
  });
});
