import { beforeEach, describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { required } from "@/lib/required";
import { removeClubMember } from "@/modules/clubs/server";
import { deletePlayer } from "@/modules/players/server";
import {
  readAvailabilities,
  storeAvailabilityEntererUnchecked,
} from "@/test/db/seed";
import { createFixtures, type FixturePlayer } from "@/test/fixtures";
import {
  answerAvailabilityRequest,
  createAvailabilityRequest,
  getAvailabilityRequest,
  getCurrentAvailabilityRequestId,
  getUnansweredAvailabilityRequests,
} from "../server";

const TODAY = parseDateOnly("2027-01-05");
const [SAT_9, SUN_10, SAT_16, SUN_17] = [
  "2027-01-09",
  "2027-01-10",
  "2027-01-16",
  "2027-01-17",
];

describe("Availability", () => {
  const fixtures = createFixtures();
  let club: Awaited<ReturnType<typeof fixtures.club>>;
  let ron: FixturePlayer;

  beforeEach(async () => {
    club = await fixtures.club();
    ron = await member("Ron", "Becker");
  });

  async function member(firstName: string, lastName: string) {
    const player = await fixtures.player({ firstName, lastName });
    await fixtures.clubMember(club.id, player.id);
    return player;
  }

  async function request(days: string[], today = TODAY) {
    const created = await createAvailabilityRequest(
      await fixtures.admin(),
      { clubId: club.id, days },
      today,
    );
    if (!created.ok) throw new Error(created.error);
    return created.id;
  }

  async function answer(
    player: { id: string },
    requestId: number,
    canPlayDays: string[],
    today = TODAY,
  ) {
    expect(
      await answerAvailabilityRequest(
        player.id,
        { requestId, canPlayDays },
        today,
      ),
    ).toEqual({ ok: true });
  }

  async function view(
    requestId: number,
    viewer: { id: string } | null = null,
    today = TODAY,
  ) {
    return required(
      await getAvailabilityRequest(requestId, {
        clubId: club.id,
        viewerId: viewer?.id ?? null,
        today,
      }),
      "Availability Request",
    );
  }

  const namesByDay = ({ days }: Awaited<ReturnType<typeof view>>) =>
    Object.fromEntries(
      days.map(({ day, canPlay }) => [day, canPlay.map((p) => p.name)]),
    );

  describe("who is asked", () => {
    it("asks a Club Member who has never played", async () => {
      const id = await request([SAT_9]);
      expect(await view(id, ron)).toMatchObject({
        askedCount: 1,
        viewer: { playerId: ron.id, hasAnswered: false, canPlayDays: [] },
      });
    });

    it("asks a past Guest", async () => {
      const played = await fixtures.tournament({ club });
      const { player: guest } = await fixtures.tournamentPlayer(played);
      const id = await request([SAT_9]);

      await answer(guest, id, [SAT_9]);
      expect(await view(id, guest)).toMatchObject({
        askedCount: 2,
        viewer: { hasAnswered: true },
      });
    });

    it("asks a former Club Member who played, once", async () => {
      const played = await fixtures.tournament({ club });
      await fixtures.tournamentPlayer(played, ron);
      const id = await request([SAT_9]);
      expect((await view(id)).askedCount).toBe(1);

      await leaveClub(ron);
      expect(await view(id, ron)).toMatchObject({
        askedCount: 1,
        viewer: { playerId: ron.id },
      });
    });

    it("doesn't ask another Club's Players or a Match's Players", async () => {
      const { player: guest } = await fixtures.tournamentPlayer(
        await fixtures.tournament(),
      );
      const { creator } = await fixtures.match(2);
      const id = await request([SAT_9]);

      expect((await view(id, guest)).viewer).toBeNull();
      expect((await view(id, creator)).viewer).toBeNull();
      expect((await view(id)).askedCount).toBe(1);
    });

    it("drops someone no longer asked from the headcounts and lists", async () => {
      const id = await request([SAT_9]);
      await answer(ron, id, [SAT_9]);
      await leaveClub(ron);

      const seen = await view(id, ron);
      expect(seen).toMatchObject({
        askedCount: 0,
        answeredCount: 0,
        viewer: null,
      });
      expect(namesByDay(seen)).toEqual({ [SAT_9]: [] });
      expect(await readAvailabilities(ron.id)).toHaveLength(1);
    });
  });

  describe("answering", () => {
    it("stores an Availability for every day shown, picked or not", async () => {
      const id = await request([SAT_9, SUN_10]);
      await answer(ron, id, [SUN_10]);

      expect(await readAvailabilities(ron.id)).toMatchObject([
        {
          clubId: club.id,
          day: parseDateOnly(SAT_9),
          canPlay: false,
          enteredByPlayerId: ron.id,
        },
        {
          clubId: club.id,
          day: parseDateOnly(SUN_10),
          canPlay: true,
          enteredByPlayerId: ron.id,
        },
      ]);
    });

    it("takes none of the days as an answer", async () => {
      const id = await request([SAT_9]);
      await answer(ron, id, []);
      expect(await view(id, ron)).toMatchObject({
        answeredCount: 1,
        viewer: { hasAnswered: true, canPlayDays: [] },
      });
    });

    it("keeps only the latest answer, and the first one's created at", async () => {
      const id = await request([SAT_9, SUN_10]);
      await answer(ron, id, [SAT_9]);
      const [first] = await readAvailabilities(ron.id);
      await storeAvailabilityEntererUnchecked(ron.id, await fixtures.admin());
      await answer(ron, id, [SUN_10]);

      const rows = await readAvailabilities(ron.id);
      expect(rows.map((row) => row.canPlay)).toEqual([false, true]);
      expect(rows[0].enteredByPlayerId).toBe(ron.id);
      expect(rows[0].createdAt).toEqual(first.createdAt);
      expect(rows[0].updatedAt.getTime()).toBeGreaterThan(
        first.updatedAt.getTime(),
      );
    });

    it("leaves a passed day as it was and stops showing it", async () => {
      const id = await request([SAT_9, SAT_16]);
      await answer(ron, id, [SAT_9]);
      const onSunday = parseDateOnly(SUN_10);
      await answer(ron, id, [SAT_16], onSunday);

      expect(
        (await readAvailabilities(ron.id)).map((row) => row.canPlay),
      ).toEqual([true, true]);
      expect(namesByDay(await view(id, ron, onSunday))).toEqual({
        [SAT_16]: ["Ron Becker"],
      });
    });

    it("still takes an answer on the day itself", async () => {
      const id = await request([SAT_9]);
      const onTheDay = parseDateOnly(SAT_9);
      await answer(ron, id, [SAT_9], onTheDay);
      expect(namesByDay(await view(id, ron, onTheDay))).toEqual({
        [SAT_9]: ["Ron Becker"],
      });
    });
  });

  describe("a day in an earlier request", () => {
    it("comes prefilled, but the Player hasn't answered until the new days are saved", async () => {
      await answer(ron, await request([SAT_9, SUN_10]), [SAT_9]);
      const later = await request([SAT_9, SUN_10, SAT_16]);

      expect(await view(later, ron)).toMatchObject({
        answeredCount: 0,
        viewer: { hasAnswered: false, canPlayDays: [SAT_9] },
      });
      await answer(ron, later, [SAT_9, SAT_16]);
      expect(await view(later, ron)).toMatchObject({
        answeredCount: 1,
        viewer: { hasAnswered: true, canPlayDays: [SAT_9, SAT_16] },
      });
    });

    it("isn't prefilled from another Club's request", async () => {
      await answer(ron, await request([SAT_9]), [SAT_9]);
      club = await fixtures.club();
      await fixtures.clubMember(club.id, ron.id);
      expect((await view(await request([SAT_9]), ron)).viewer).toMatchObject({
        hasAnswered: false,
        canPlayDays: [],
      });
    });
  });

  describe("who has answered", () => {
    it("counts a Player with an answer for every day that hasn't passed", async () => {
      await answer(ron, await request([SAT_16]), [SAT_16]);
      const id = await request([SAT_9, SAT_16]);

      expect((await view(id, ron)).viewer?.hasAnswered).toBe(false);
      expect(
        (await view(id, ron, parseDateOnly(SUN_10))).viewer?.hasAnswered,
      ).toBe(true);
    });

    it("counts nobody once every day has passed", async () => {
      const id = await request([SAT_9]);
      expect(await view(id, ron, parseDateOnly(SUN_10))).toMatchObject({
        days: [],
        answeredCount: 0,
        viewer: { hasAnswered: false },
      });
    });
  });

  it("lists who can play each day in name order, leaving out those who can't and those who haven't answered", async () => {
    const [al, bev] = [
      await member("Al", "Moreno"),
      await member("Bev", "Castillo"),
    ];
    await member("Carl", "Jensen");
    const id = await request([SUN_10, SAT_9]);
    await answer(ron, id, [SAT_9]);
    await answer(al, id, [SAT_9, SUN_10]);
    await answer(bev, id, [SAT_9]);

    const seen = await view(id);
    expect(namesByDay(seen)).toEqual({
      [SAT_9]: ["Al Moreno", "Bev Castillo", "Ron Becker"],
      [SUN_10]: ["Al Moreno"],
    });
    expect(seen.days.map(({ day }) => day)).toEqual([SAT_9, SUN_10]);
    expect(seen).toMatchObject({
      askedCount: 4,
      answeredCount: 3,
      viewer: null,
    });
  });

  it("says who entered a Player's days, unless it was the Player or someone since deleted", async () => {
    const dana = await fixtures.player({
      firstName: "Dana",
      lastName: "Whitfield",
    });
    const id = await request([SAT_9]);
    await answer(ron, id, [SAT_9]);
    const enteredBy = async () =>
      (await view(id)).days[0].canPlay.map((p) => p.enteredBy);

    expect(await enteredBy()).toEqual([null]);
    await storeAvailabilityEntererUnchecked(ron.id, dana.id);
    expect(await enteredBy()).toEqual(["Dana Whitfield"]);
    await deletePlayer(await fixtures.admin(), dana.id);
    expect(await enteredBy()).toEqual([null]);
  });

  describe("a Club's current request", () => {
    const current = (today = TODAY) =>
      getCurrentAvailabilityRequestId(club.id, today);

    it("is the newest with a day still to come", async () => {
      const older = await request([SAT_16]);
      const newer = await request([SAT_9]);

      expect(await current()).toBe(newer);
      expect(await current(parseDateOnly(SAT_9))).toBe(newer);
      expect(await current(parseDateOnly(SUN_10))).toBe(older);
      expect(await current(parseDateOnly(SUN_17))).toBeNull();
    });

    it("is none for a Club that hasn't asked", async () => {
      await request([SAT_9]);
      club = await fixtures.club();
      expect(await current()).toBeNull();
    });

    it("leaves an older request open until its days pass", async () => {
      const older = await request([SAT_16]);
      await request([SAT_9]);
      await answer(ron, older, [SAT_16]);
      expect((await view(older, ron)).viewer?.hasAnswered).toBe(true);
    });
  });

  describe("a Player's unanswered requests", () => {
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
      await answer(await member("Al", "Moreno"), id, [SAT_9]);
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
      club = await fixtures.club();
      await fixtures.clubMember(club.id, ron.id);
      const second = await request([SAT_9, SUN_10]);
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

  it("isn't found under another Club or an unknown id", async () => {
    const id = await request([SAT_9]);
    const other = await fixtures.club();
    const find = (requestId: number, clubId: number) =>
      getAvailabilityRequest(requestId, {
        clubId,
        viewerId: null,
        today: TODAY,
      });
    expect(await find(id, other.id)).toBeNull();
    expect(await find(id + 1, club.id)).toBeNull();
  });

  describe("refuses an answer", () => {
    const refusal = async (
      player: { id: string },
      requestId: number,
      canPlayDays: string[],
      today = TODAY,
    ) => {
      const before = await readAvailabilities(player.id);
      const result = await answerAvailabilityRequest(
        player.id,
        { requestId, canPlayDays },
        today,
      );
      expect(await readAvailabilities(player.id)).toEqual(before);
      return result;
    };
    const PASSED = {
      ok: false,
      error: "That day has passed. Reload the page to see what's left.",
    };

    it("from a Player who isn't asked, a Platform Admin included", async () => {
      const id = await request([SAT_9]);
      const error = "Only this Club's Club Members and past Guests can answer.";
      expect(await refusal(await fixtures.player(), id, [SAT_9])).toEqual({
        ok: false,
        error,
      });
      expect(
        await refusal({ id: await fixtures.admin() }, id, [SAT_9]),
      ).toEqual({ ok: false, error });
    });

    it("to an unknown request", async () => {
      expect(await refusal(ron, 1, [])).toEqual({
        ok: false,
        error: "Availability Request not found.",
      });
    });

    it("for a day not in the request", async () => {
      const id = await request([SAT_9]);
      expect(await refusal(ron, id, [SAT_9, SUN_10])).toEqual({
        ok: false,
        error: "That day isn't in this Availability Request.",
      });
    });

    it("for a passed day", async () => {
      const id = await request([SAT_9, SAT_16]);
      expect(
        await refusal(ron, id, [SAT_9, SAT_16], parseDateOnly(SUN_10)),
      ).toEqual(PASSED);
    });

    it("once every day has passed", async () => {
      const id = await request([SAT_9]);
      expect(await refusal(ron, id, [], parseDateOnly(SUN_10))).toEqual(PASSED);
    });
  });

  describe("creating a request", () => {
    const create = async (
      days: string[],
      { clubId = club.id, by }: { clubId?: number; by?: string } = {},
    ) =>
      createAvailabilityRequest(
        by ?? (await fixtures.admin()),
        { clubId, days },
        TODAY,
      );

    it("asks about a repeated day once", async () => {
      const id = await request([SAT_9, SAT_9]);
      expect((await view(id)).days).toHaveLength(1);
    });

    it("refuses anyone but a Platform Admin", async () => {
      expect(await create([SAT_9], { by: ron.id })).toEqual({
        ok: false,
        error: "Only Platform Admins can send Availability Requests.",
      });
    });

    it.each([
      [[], "Pick at least one day."],
      [[SAT_9, "2027-01-11"], "Every day must be a Saturday or Sunday."],
      [[SAT_9, "2027-01-03"], "Every day must be after today."],
    ])("refuses the days %j", async (days, error) => {
      expect(await create(days)).toEqual({ ok: false, error });
    });

    it("refuses today itself", async () => {
      expect(
        await createAvailabilityRequest(
          await fixtures.admin(),
          { clubId: club.id, days: [SAT_9] },
          parseDateOnly(SAT_9),
        ),
      ).toEqual({ ok: false, error: "Every day must be after today." });
    });

    it("refuses an unknown Club", async () => {
      expect(await create([SAT_9], { clubId: club.id + 1 })).toEqual({
        ok: false,
        error: "Club not found.",
      });
    });
  });

  async function leaveClub(player: { id: string }) {
    await removeClubMember(await fixtures.admin(), {
      clubId: club.id,
      playerId: player.id,
    });
  }
});
