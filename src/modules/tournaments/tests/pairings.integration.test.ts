import { beforeEach, describe, expect, it } from "vitest";

import { getRoundById } from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import {
  comparePairingMembers,
  PAIRING_MAX_MEMBERS,
} from "@/modules/tournaments";
import { warmConnections } from "@/test/db/connections";
import { holdTransaction, lockRow, waitForLockWaits } from "@/test/db/locks";
import { createFixtures } from "@/test/fixtures";

describe("Pairings", () => {
  const fixtures = createFixtures();
  const missingId = 2_000_000_000;
  const tournamentFixture = () => fixtures.tournament();
  const playerFixture = (f: Awaited<ReturnType<typeof tournamentFixture>>) =>
    fixtures.tournamentPlayer(f);

  let adminId: string;

  async function createPairing(tournamentId: number) {
    const result = await tournaments.createPairing(adminId, { tournamentId });
    if (!result.ok || result.id == null)
      throw new Error(result.ok ? "Missing Pairing id" : result.error);
    return result.id;
  }

  async function newPlayerId() {
    return (await fixtures.player()).id;
  }

  beforeEach(async () => {
    adminId = await fixtures.admin();
  });

  it("creates a numbered Pairing for an admin", async () => {
    const { tournament } = await tournamentFixture();
    const id = await createPairing(tournament.id);

    expect(
      await tournaments.getPairingsForTournament(tournament.id),
    ).toMatchObject([{ id, name: "Pairing 1", members: [] }]);
  });

  it("rejects every Pairing mutation from a non-admin", async () => {
    const { tournament } = await tournamentFixture();
    const pairingId = await createPairing(tournament.id);
    const nonPlatformAdminId = await newPlayerId();

    expect(
      await tournaments.createPairing(nonPlatformAdminId, {
        tournamentId: tournament.id,
      }),
    ).toEqual({ ok: false, error: "Only admins can manage Pairings." });
    expect(
      await tournaments.renamePairing(nonPlatformAdminId, {
        pairingId,
        name: "Late tee",
      }),
    ).toEqual({ ok: false, error: "Only admins can manage Pairings." });
    expect(
      await tournaments.deletePairing(nonPlatformAdminId, { pairingId }),
    ).toEqual({
      ok: false,
      error: "Only admins can manage Pairings.",
    });
    expect(
      await tournaments.getPairingsForTournament(tournament.id),
    ).toMatchObject([{ id: pairingId, name: "Pairing 1" }]);
  });

  it("names each new Pairing by number without reusing a deleted number", async () => {
    const { tournament } = await tournamentFixture();
    const first = await createPairing(tournament.id);
    await createPairing(tournament.id);
    expect(
      (await tournaments.getPairingsForTournament(tournament.id)).map(
        ({ name }) => name,
      ),
    ).toEqual(["Pairing 1", "Pairing 2"]);

    expect(
      await tournaments.deletePairing(adminId, { pairingId: first }),
    ).toMatchObject({ ok: true });
    await createPairing(tournament.id);
    expect(
      (await tournaments.getPairingsForTournament(tournament.id)).map(
        ({ name }) => name,
      ),
    ).toEqual(["Pairing 2", "Pairing 3"]);
  });

  it("frees the last number again once its Pairing is deleted", async () => {
    const { tournament } = await tournamentFixture();
    await createPairing(tournament.id);
    const second = await createPairing(tournament.id);

    expect(
      await tournaments.deletePairing(adminId, { pairingId: second }),
    ).toMatchObject({ ok: true });
    await createPairing(tournament.id);
    expect(
      (await tournaments.getPairingsForTournament(tournament.id)).map(
        ({ name }) => name,
      ),
    ).toEqual(["Pairing 1", "Pairing 2"]);
  });

  it("gives two concurrent creates distinct numbers", async () => {
    const { tournament } = await tournamentFixture();
    const lock = await holdTransaction((tx) =>
      lockRow(tx, "tournaments", tournament.id),
    );
    let creates: Promise<number>[] = [];
    try {
      creates = [createPairing(tournament.id), createPairing(tournament.id)];
      await waitForLockWaits("tournaments", 2);
    } finally {
      lock.release();
      await lock.done;
    }
    await Promise.all(creates);

    expect(
      (await tournaments.getPairingsForTournament(tournament.id)).map(
        ({ name }) => name,
      ),
    ).toEqual(["Pairing 1", "Pairing 2"]);
  });

  it("numbers Pairings per Tournament", async () => {
    const { tournament: first } = await tournamentFixture();
    const { tournament: second } = await tournamentFixture();
    await createPairing(first.id);
    await createPairing(second.id);
    expect(
      (await tournaments.getPairingsForTournament(second.id)).map(
        ({ name }) => name,
      ),
    ).toEqual(["Pairing 1"]);
  });

  it("renames a Pairing", async () => {
    const { tournament } = await tournamentFixture();
    const pairingId = await createPairing(tournament.id);

    expect(
      await tournaments.renamePairing(adminId, {
        pairingId,
        name: "  8:30 tee  ",
      }),
    ).toMatchObject({ ok: true });
    expect(
      await tournaments.getPairingsForTournament(tournament.id),
    ).toMatchObject([{ id: pairingId, name: "8:30 tee" }]);
    expect(
      await tournaments.renamePairing(adminId, { pairingId, name: "   " }),
    ).toEqual({ ok: false, error: "Name is required" });
    expect(
      await tournaments.renamePairing(adminId, {
        pairingId,
        name: "x".repeat(61),
      }),
    ).toEqual({ ok: false, error: "Name is too long" });
    expect(
      await tournaments.renamePairing(adminId, {
        pairingId,
        name: "x".repeat(60),
      }),
    ).toEqual({ ok: true, id: pairingId });
  });

  it("assigns an unassigned Round to a Pairing", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const { player, round } = await playerFixture(f);
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toMatchObject([{ roundId: round.id, playerId: player.id }]);

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: round.id,
      }),
    ).toMatchObject({ ok: true });
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([
      { id: pairingId, members: [{ roundId: round.id, playerId: player.id }] },
    ]);
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toEqual([]);
  });

  it("moves a Round from one Pairing to another", async () => {
    const f = await tournamentFixture();
    const first = await createPairing(f.tournament.id);
    const second = await createPairing(f.tournament.id);
    const { round } = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId: first,
      roundId: round.id,
    });

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId: second,
        roundId: round.id,
      }),
    ).toMatchObject({ ok: true });
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([
      { id: first, members: [] },
      { id: second, members: [{ roundId: round.id }] },
    ]);
  });

  it("removes a Round from its Pairing without removing the player from the Tournament", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const { round } = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId,
      roundId: round.id,
    });

    expect(
      await tournaments.removeRoundFromPairing(adminId, { roundId: round.id }),
    ).toMatchObject({ ok: true });
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([{ id: pairingId, members: [] }]);
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toMatchObject([{ roundId: round.id }]);
    expect(await getRoundById(round.id)).toMatchObject({
      tournamentId: f.tournament.id,
    });
  });

  it("leaves a player added after grouping unassigned", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const early = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId,
      roundId: early.round.id,
    });

    const late = await playerFixture(f);
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toMatchObject([{ roundId: late.round.id }]);
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([{ members: [{ roundId: early.round.id }] }]);
  });

  it("orders a Pairing's members and the unassigned Rounds as the board orders them", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const surname = crypto.randomUUID();
    const entrant = async (firstName: string, lastName: string) =>
      fixtures.tournamentPlayer(
        f,
        await fixtures.player({ firstName, lastName }),
      );
    const zulu = await entrant("", `Zulu ${surname}`);
    const yan = await entrant("Yan", surname);
    const mia = await entrant("Mia", surname);
    const able = await entrant("", `Able ${surname}`);
    for (const { round } of [able, mia]) {
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: round.id,
      });
    }

    const [pairing] = await tournaments.getPairingsForTournament(
      f.tournament.id,
    );
    expect(pairing.members.map(({ roundId }) => roundId)).toEqual([
      able.round.id,
      mia.round.id,
    ]);
    expect(
      [...pairing.members]
        .sort(comparePairingMembers)
        .map(({ roundId }) => roundId),
    ).toEqual(pairing.members.map(({ roundId }) => roundId));
    const unassigned = await tournaments.getUnassignedRoundsForTournament(
      f.tournament.id,
    );
    expect(unassigned.map(({ roundId }) => roundId)).toEqual([
      yan.round.id,
      zulu.round.id,
    ]);
    expect([...unassigned].sort(comparePairingMembers)).toEqual(unassigned);
  });

  it("rejects a fifth Round with a message", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const field = [];
    for (let i = 0; i < 5; i += 1) field.push((await playerFixture(f)).round);
    for (const round of field.slice(0, 4)) {
      expect(
        await tournaments.assignRoundToPairing(adminId, {
          pairingId,
          roundId: round.id,
        }),
      ).toMatchObject({ ok: true });
    }

    const fifth = await tournaments.assignRoundToPairing(adminId, {
      pairingId,
      roundId: field[4].id,
    });
    expect(fifth).toEqual({
      ok: false,
      error: "A Pairing holds at most 4 players.",
    });
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toMatchObject([{ roundId: field[4].id }]);
  });

  it("admits only one of two simultaneous assignments to the last place", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const field = [];
    for (let i = 0; i < 5; i += 1) field.push((await playerFixture(f)).round);
    for (const round of field.slice(0, 3)) {
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: round.id,
      });
    }

    await warmConnections(2);
    const results = await Promise.all(
      field.slice(3).map((round) =>
        tournaments.assignRoundToPairing(adminId, {
          pairingId,
          roundId: round.id,
        }),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([
      { ok: false, error: "A Pairing holds at most 4 players." },
    ]);
    const [pairing] = await tournaments.getPairingsForTournament(
      f.tournament.id,
    );
    expect(pairing.members).toHaveLength(PAIRING_MAX_MEMBERS);
    const unassigned = await tournaments.getUnassignedRoundsForTournament(
      f.tournament.id,
    );
    expect(unassigned).toHaveLength(1);
    expect(field.slice(3).map((round) => round.id)).toContain(
      unassigned[0].roundId,
    );
    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: field[0].id,
      }),
    ).toEqual({ ok: true, id: field[0].id });
  });

  it("rejects a Round from another Tournament", async () => {
    const f = await tournamentFixture();
    const other = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const { round } = await playerFixture(other);

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: round.id,
      }),
    ).toEqual({ ok: false, error: "That player is not in this Tournament." });
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([{ members: [] }]);
  });

  it("rejects membership changes from a non-admin", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const assigned = await playerFixture(f);
    const unassigned = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId,
      roundId: assigned.round.id,
    });
    const nonPlatformAdminId = await newPlayerId();

    expect(
      await tournaments.assignRoundToPairing(nonPlatformAdminId, {
        pairingId,
        roundId: unassigned.round.id,
      }),
    ).toEqual({ ok: false, error: "Only admins can manage Pairings." });
    expect(
      await tournaments.removeRoundFromPairing(nonPlatformAdminId, {
        roundId: assigned.round.id,
      }),
    ).toEqual({ ok: false, error: "Only admins can manage Pairings." });
    expect(
      await tournaments.getPairingsForTournament(f.tournament.id),
    ).toMatchObject([{ members: [{ roundId: assigned.round.id }] }]);
  });

  it("reassigns a player whose scores already exist and leaves those scores untouched", async () => {
    const f = await tournamentFixture();
    const first = await createPairing(f.tournament.id);
    const second = await createPairing(f.tournament.id);
    const { round } = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId: first,
      roundId: round.id,
    });
    await fixtures.scores(round.id, [{ hole: 1, strokes: 4, putts: 2 }]);

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId: second,
        roundId: round.id,
      }),
    ).toMatchObject({ ok: true });
    expect((await getRoundById(round.id))?.scores).toMatchObject([
      { hole: 1, strokes: 4, putts: 2 },
    ]);
  });

  it("returns a deleted Pairing's members to unassigned without removing their Rounds", async () => {
    const f = await tournamentFixture();
    const pairingId = await createPairing(f.tournament.id);
    const { round } = await playerFixture(f);
    await tournaments.assignRoundToPairing(adminId, {
      pairingId,
      roundId: round.id,
    });

    expect(
      await tournaments.deletePairing(adminId, { pairingId }),
    ).toMatchObject({ ok: true });
    expect(await tournaments.getPairingsForTournament(f.tournament.id)).toEqual(
      [],
    );
    expect(
      await tournaments.getUnassignedRoundsForTournament(f.tournament.id),
    ).toMatchObject([{ roundId: round.id }]);
  });

  it("refuses a Pairing for a Tournament that does not exist", async () => {
    expect(
      await tournaments.createPairing(adminId, { tournamentId: missingId }),
    ).toEqual({ ok: false, error: "Tournament not found." });
  });

  it("refuses to rename, delete or fill a Pairing that does not exist", async () => {
    const t = await tournamentFixture();
    const { round } = await playerFixture(t);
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

  it("refuses a Round that does not exist", async () => {
    const t = await tournamentFixture();
    const pairingId = await createPairing(t.tournament.id);

    expect(
      await tournaments.assignRoundToPairing(adminId, {
        pairingId,
        roundId: missingId,
      }),
    ).toEqual({ ok: false, error: "Player's round not found." });
  });

  it("refuses to remove a Round that is not in a Pairing", async () => {
    const t = await tournamentFixture();
    const { round } = await playerFixture(t);

    expect(
      await tournaments.removeRoundFromPairing(adminId, { roundId: round.id }),
    ).toEqual({ ok: false, error: "That player is not in a Pairing." });
  });
});
