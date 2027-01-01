import { beforeEach, describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { createFixtures, type FixturePlayer } from "@/test/fixtures";
import { getPlayerAvailabilityRequests } from "../server";
import {
  SAT_16,
  SAT_9,
  SUN_10,
  SUN_17,
  TODAY,
  withAvailabilityFixtures,
} from "./availability-fixtures";

describe("A Player's Availability Requests", () => {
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

  const requestsFor = async (player: { id: string }, today = TODAY) =>
    (await getPlayerAvailabilityRequests(player.id, today)).map(
      ({ id, days, hasAnswered, canPlayCount }) => ({
        id,
        days: days.map(({ day }) => day),
        hasAnswered,
        canPlayCount,
      }),
    );

  it("hold a Club's current request before and after the Player answers it", async () => {
    const id = await request([SUN_10, SAT_9]);
    const unanswered = {
      id,
      clubHandle: club.handle,
      clubName: club.name,
      clubLogo: null,
      days: [{ day: SAT_9 }, { day: SUN_10 }],
      hasAnswered: false,
      canPlayCount: 0,
    };
    expect(await getPlayerAvailabilityRequests(ron.id, TODAY)).toEqual([
      unanswered,
    ]);

    await answer(ron, id, [SAT_9]);
    expect(await getPlayerAvailabilityRequests(ron.id, TODAY)).toEqual([
      { ...unanswered, hasAnswered: true, canPlayCount: 1 },
    ]);
  });

  it("follow a changed answer, and count can't play as an answer", async () => {
    const id = await request([SAT_9, SUN_10]);
    await answer(ron, id, [SAT_9, SUN_10]);
    expect(await requestsFor(ron)).toMatchObject([
      { hasAnswered: true, canPlayCount: 2 },
    ]);

    await answer(ron, id, []);
    expect(await requestsFor(ron)).toMatchObject([
      { hasAnswered: true, canPlayCount: 0 },
    ]);
  });

  it("don't count another Player's answer", async () => {
    const id = await request([SAT_9]);
    await answer(await clubMember(club.id, "Al", "Moreno"), id, [SAT_9]);
    expect(await requestsFor(ron)).toEqual([
      { id, days: [SAT_9], hasAnswered: false, canPlayCount: 0 },
    ]);
  });

  it("are unanswered again when a newer request adds a day", async () => {
    await answer(ron, await request([SAT_9]), [SAT_9]);
    const later = await request([SAT_9, SAT_16]);
    expect(await requestsFor(ron)).toEqual([
      { id: later, days: [SAT_9, SAT_16], hasAnswered: false, canPlayCount: 1 },
    ]);
  });

  it("leave out passed days, and a request whose days have all passed", async () => {
    const id = await request([SAT_9, SAT_16]);
    await answer(ron, id, [SAT_9, SAT_16]);
    expect(await requestsFor(ron, parseDateOnly(SAT_9))).toMatchObject([
      { id, days: [SAT_9, SAT_16], canPlayCount: 2 },
    ]);
    expect(await requestsFor(ron, parseDateOnly(SUN_10))).toMatchObject([
      { id, days: [SAT_16], canPlayCount: 1 },
    ]);
    expect(await requestsFor(ron, parseDateOnly(SUN_17))).toEqual([]);
  });

  it("hold only a Club's newest request", async () => {
    await request([SAT_16]);
    const newest = await request([SAT_9]);
    expect(await requestsFor(ron)).toMatchObject([{ id: newest }]);
  });

  it("hold one per Club, answered separately", async () => {
    const first = await request([SAT_9]);
    const other = await fixtures.club();
    await fixtures.clubMember(other.id, ron.id);
    const second = await requestDays(other.id, [SAT_9, SUN_10]);

    await answer(ron, first, [SAT_9]);
    const requests = await requestsFor(ron);
    expect(requests).toHaveLength(2);
    expect(requests).toEqual(
      expect.arrayContaining([
        { id: first, days: [SAT_9], hasAnswered: true, canPlayCount: 1 },
        {
          id: second,
          days: [SAT_9, SUN_10],
          hasAnswered: false,
          canPlayCount: 0,
        },
      ]),
    );
  });

  it("include a past Guest's, but not those of a Player who isn't asked", async () => {
    const played = await fixtures.tournament({ club });
    const { player: guest } = await fixtures.tournamentPlayer(played);
    const id = await request([SAT_9]);

    expect(await requestsFor(guest)).toMatchObject([{ id, days: [SAT_9] }]);
    expect(await requestsFor(await fixtures.player())).toEqual([]);
  });
});
