import { beforeEach, describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { createFixtures, type FixturePlayer } from "@/test/fixtures";
import { getUnansweredAvailabilityRequests } from "../server";
import {
  SAT_16,
  SAT_9,
  SUN_10,
  SUN_17,
  TODAY,
  withAvailabilityFixtures,
} from "./availability-fixtures";

describe("Unanswered Availability Requests", () => {
  const fixtures = createFixtures();
  const { answer, clubMember, requestDays } =
    withAvailabilityFixtures(fixtures);
  let club: Awaited<ReturnType<typeof fixtures.club>>;
  let ron: FixturePlayer;

  beforeEach(async () => {
    club = await fixtures.club();
    ron = await clubMember(club.id, "Ron", "Becker");
  });

  const request = (days: string[]) => requestDays(club.id, days);

  const unanswered = async (player: { id: string }, today = TODAY) =>
    (await getUnansweredAvailabilityRequests(player.id, today)).map(
      ({ id, days }) => ({ id, days: days.map(({ day }) => day) }),
    );

  it("hold a Club's current request until the Player answers it", async () => {
    const id = await request([SUN_10, SAT_9]);
    expect(await getUnansweredAvailabilityRequests(ron.id, TODAY)).toEqual([
      {
        id,
        clubHandle: club.handle,
        clubName: club.name,
        clubLogo: null,
        days: [{ day: SAT_9 }, { day: SUN_10 }],
      },
    ]);

    await answer(ron, id, []);
    expect(await unanswered(ron)).toEqual([]);
  });

  it("don't count another Player's answer", async () => {
    const id = await request([SAT_9]);
    await answer(await clubMember(club.id, "Al", "Moreno"), id, [SAT_9]);
    expect(await unanswered(ron)).toEqual([{ id, days: [SAT_9] }]);
  });

  it("keep a request that adds a day to those already answered", async () => {
    await answer(ron, await request([SAT_9]), [SAT_9]);
    const later = await request([SAT_9, SAT_16]);
    expect(await unanswered(ron)).toEqual([
      { id: later, days: [SAT_9, SAT_16] },
    ]);
  });

  it("leave out passed days, and a request whose days have all passed", async () => {
    await answer(ron, await request([SAT_16]), [SAT_16]);
    const id = await request([SAT_9, SAT_16]);
    expect(await unanswered(ron, parseDateOnly(SAT_9))).toEqual([
      { id, days: [SAT_9, SAT_16] },
    ]);
    expect(await unanswered(ron, parseDateOnly(SUN_10))).toEqual([]);

    const last = await request([SUN_17]);
    expect(await unanswered(ron, parseDateOnly(SUN_17))).toEqual([
      { id: last, days: [SUN_17] },
    ]);
    expect(await unanswered(ron, parseDateOnly("2027-01-18"))).toEqual([]);
  });

  it("leave out an older request once a newer one is answered", async () => {
    await request([SAT_16]);
    await answer(ron, await request([SAT_9]), [SAT_9]);
    expect(await unanswered(ron)).toEqual([]);
  });

  it("hold one per Club, answered separately", async () => {
    const first = await request([SAT_9]);
    const other = await fixtures.club();
    await fixtures.clubMember(other.id, ron.id);
    const second = await requestDays(other.id, [SAT_9, SUN_10]);
    expect(await unanswered(ron)).toHaveLength(2);
    expect(await unanswered(ron)).toEqual(
      expect.arrayContaining([
        { id: first, days: [SAT_9] },
        { id: second, days: [SAT_9, SUN_10] },
      ]),
    );

    await answer(ron, first, [SAT_9]);
    expect(await unanswered(ron)).toEqual([
      { id: second, days: [SAT_9, SUN_10] },
    ]);
  });

  it("include a past Guest's, but not those of a Player who isn't asked", async () => {
    const played = await fixtures.tournament({ club });
    const { player: guest } = await fixtures.tournamentPlayer(played);
    const id = await request([SAT_9]);

    expect(await unanswered(guest)).toEqual([{ id, days: [SAT_9] }]);
    expect(await unanswered(await fixtures.player())).toEqual([]);
  });
});
