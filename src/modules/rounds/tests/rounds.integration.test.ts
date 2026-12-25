import { describe, expect, it } from "vitest";

import { holdTransaction, lockRow, waitForLockWaits } from "@/test/db/locks";
import { createFixtures } from "@/test/fixtures";
import * as rounds from "../server";

describe("Rounds", () => {
  const fixtures = createFixtures();

  async function roundRow(id: number) {
    return (await rounds.getRoundById(id)) ?? null;
  }

  describe("delete Round", () => {
    it("lets the Round's player delete it", async () => {
      const { players } = await fixtures.match(2);
      const [a] = players;

      expect(await rounds.deleteRound(a.player.id, a.round.id)).toEqual({
        ok: true,
      });

      expect(await roundRow(a.round.id)).toBeNull();
    });

    it("lets an admin delete someone else's Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const admin = await fixtures.player({ platformAdmin: true });

      expect(await rounds.deleteRound(admin.id, player.round.id)).toEqual({
        ok: true,
      });
      expect(await roundRow(player.round.id)).toBeNull();
    });

    it("gives a Scorer who can't manage the Round a distinct error and keeps it", async () => {
      const { players } = await fixtures.match(2);
      const [a, b] = players;

      expect(await rounds.deleteRound(b.player.id, a.round.id)).toMatchObject({
        ok: false,
        error: "You can't delete this Round.",
      });
      expect(await roundRow(a.round.id)).not.toBeNull();
    });

    it("waits for an edit of the Round's Match before deleting", async () => {
      const { match, players } = await fixtures.match(2);
      const [a] = players;
      const edit = await holdTransaction((tx) =>
        lockRow(tx, "matches", match.id),
      );

      const deletion = rounds.deleteRound(a.player.id, a.round.id);
      try {
        await waitForLockWaits("matches", 1);
        expect(await roundRow(a.round.id)).not.toBeNull();
      } finally {
        edit.release();
        await edit.done;
      }

      expect(await deletion).toEqual({ ok: true });
      expect(await roundRow(a.round.id)).toBeNull();
    });

    it("waits for an edit of the Round's Tournament before deleting", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const edit = await holdTransaction((tx) =>
        lockRow(tx, "tournaments", t.tournament.id),
      );

      const deletion = rounds.deleteRound(player.player.id, player.round.id);
      try {
        await waitForLockWaits("tournaments", 1);
        expect(await roundRow(player.round.id)).not.toBeNull();
      } finally {
        edit.release();
        await edit.done;
      }

      expect(await deletion).toEqual({ ok: true });
      expect(await roundRow(player.round.id)).toBeNull();
    });

    it("reports a Round that doesn't exist", async () => {
      const player = await fixtures.player();

      expect(await rounds.deleteRound(player.id, 2_147_483_000)).toMatchObject({
        ok: false,
        error: "Round not found.",
      });
    });

    it("reports not found to someone who can't score the Round", async () => {
      const t = await fixtures.tournament();
      const player = await fixtures.tournamentPlayer(t);
      const stranger = await fixtures.tournamentPlayer(t);

      expect(
        await rounds.deleteRound(stranger.player.id, player.round.id),
      ).toMatchObject({ ok: false, error: "Round not found." });
      expect(await roundRow(player.round.id)).not.toBeNull();
    });
  });
});
