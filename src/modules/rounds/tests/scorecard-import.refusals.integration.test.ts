import { describe, expect, it } from "vitest";

import { createFixtures } from "@/test/fixtures";
import {
  cardFor,
  scorecardImportHarness,
  strokesOf,
} from "./scorecard-import-fixtures";

// Each refusal comes before the parser runs, so it costs nothing and writes
// nothing.
describe("Round Scorecard Import refusals", () => {
  const fixtures = createFixtures();
  const { importCard, parseImage } = scorecardImportHarness();

  async function soloEntrant() {
    const t = await fixtures.tournament();
    const entrant = await fixtures.tournamentPlayer(t);
    return {
      playerId: entrant.player.id,
      roundId: entrant.round.id,
      event: { kind: "tournament" as const, id: t.tournament.id },
    };
  }

  it.each([0, -1, 1.5])("refuses Event id %d", async (eventId) => {
    const { playerId, roundId } = await soloEntrant();

    expect(
      await importCard(
        playerId,
        { kind: "tournament", id: eventId },
        cardFor([roundId]),
      ),
    ).toEqual({ ok: false, error: "Event not found." });
    expect(parseImage).not.toHaveBeenCalled();
  });

  it.each([
    ["no image", null, "Choose a scorecard image."],
    ["a blank image", "   ", "Choose a scorecard image."],
    [
      "an image from outside Blob storage",
      "https://example.com/card.jpg",
      "Upload the scorecard image again.",
    ],
  ])("refuses %s", async (_, imageUrl, error) => {
    const { playerId, roundId, event } = await soloEntrant();
    const formData = cardFor([roundId]);
    if (imageUrl == null) formData.delete("scorecardImgUrl");
    else formData.set("scorecardImgUrl", imageUrl);

    expect(await importCard(playerId, event, formData)).toEqual({
      ok: false,
      error,
    });
    expect(parseImage).not.toHaveBeenCalled();
  });

  it("refuses a card with no valid Round selected", async () => {
    const { playerId, event } = await soloEntrant();

    expect(
      await importCard(playerId, event, cardFor(["abc", "0", "-3", "1.5"])),
    ).toEqual({ ok: false, error: "Select at least one player." });
    expect(parseImage).not.toHaveBeenCalled();
  });

  it("refuses notes over 1,000 characters", async () => {
    const { playerId, roundId, event } = await soloEntrant();

    expect(
      await importCard(
        playerId,
        event,
        cardFor([roundId], { notes: "x".repeat(1_001) }),
      ),
    ).toEqual({ ok: false, error: "Notes must be 1,000 characters or fewer." });
    expect(parseImage).not.toHaveBeenCalled();
  });

  it("accepts 1,000 characters of notes, trimmed, and passes them to the parser", async () => {
    const { playerId, roundId, event } = await soloEntrant();
    const notes = "x".repeat(1_000);

    expect(
      await importCard(
        playerId,
        event,
        cardFor([roundId], { notes: ` ${notes} ` }),
      ),
    ).toMatchObject({ ok: true });
    expect(parseImage.mock.calls[0][2].additionalContext).toBe(notes);
  });

  it("passes the parser empty notes when there are none", async () => {
    const { playerId, roundId, event } = await soloEntrant();

    await importCard(playerId, event, cardFor([roundId]));

    expect(parseImage.mock.calls[0][2].additionalContext).toBe("");
  });

  it("refuses a course without 18 holes", async () => {
    const nineHoles = await fixtures.course({
      holes: Array.from({ length: 9 }, (_, index) => ({
        hole: index + 1,
        par: 4,
        handicap: index + 1,
      })),
    });
    const t = await fixtures.tournament({ on: nineHoles });
    const entrant = await fixtures.tournamentPlayer(t);

    expect(
      await importCard(
        entrant.player.id,
        { kind: "tournament", id: t.tournament.id },
        cardFor([entrant.round.id]),
      ),
    ).toEqual({
      ok: false,
      error: "This course needs 18 configured holes before importing scores.",
    });
    expect(parseImage).not.toHaveBeenCalled();
    expect(await strokesOf(entrant.round.id)).toBe(0);
  });
});
