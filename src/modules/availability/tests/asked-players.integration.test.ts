import { beforeEach, describe, expect, it } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { required } from "@/lib/required";
import { readAvailabilities } from "@/test/db/seed";
import { createFixtures, type FixturePlayer } from "@/test/fixtures";
import {
  answerAvailabilityRequest,
  answerForPlayer,
  createAvailabilityRequest,
  getAvailabilityRequest,
  recordAvailabilityEmails,
  setAvailabilityEmailOptOut,
} from "../server";

const TODAY = parseDateOnly("2027-01-05");
const [SAT_9, SUN_10] = ["2027-01-09", "2027-01-10"];

describe("A Platform Admin's view of the Players an Availability Request asks", () => {
  const fixtures = createFixtures();
  let club: Awaited<ReturnType<typeof fixtures.club>>;
  let adminId: string;
  let ron: FixturePlayer;
  let requestId: number;

  beforeEach(async () => {
    club = await fixtures.club();
    adminId = await fixtures.admin();
    ron = await member("Ron", "Becker");
    requestId = await request();
  });

  async function member(firstName: string, lastName: string) {
    const player = await fixtures.player({ firstName, lastName });
    await fixtures.clubMember(club.id, player.id);
    return player;
  }

  async function pastGuest() {
    const played = await fixtures.tournament({ club });
    return (await fixtures.tournamentPlayer(played)).player;
  }

  async function request() {
    const created = await createAvailabilityRequest(
      adminId,
      { clubId: club.id, days: [SAT_9, SUN_10] },
      TODAY,
    );
    if (!created.ok) throw new Error(created.error);
    return created.id;
  }

  const view = async (viewerId: string | null, id = requestId) =>
    required(
      await getAvailabilityRequest(id, {
        clubId: club.id,
        viewerId,
        today: TODAY,
      }),
      "Availability Request",
    );
  const askedPlayers = async (id = requestId) =>
    required((await view(adminId, id)).askedPlayers, "asked Players");
  const asked = async (player: { id: string }, id = requestId) =>
    (await askedPlayers(id)).find((p) => p.playerId === player.id);
  const email = (player: { id: string }, id = requestId) =>
    recordAvailabilityEmails(id, [{ playerId: player.id, resendId: "re_1" }]);
  const optOut = (
    player: { id: string },
    hasOptedOut: boolean,
    { by = adminId, clubId = club.id } = {},
  ) =>
    setAvailabilityEmailOptOut(by, {
      clubId,
      playerId: player.id,
      hasOptedOut,
    });
  const answerFor = (
    player: { id: string },
    canPlayDays: string[],
    { by = adminId, id = requestId, today = TODAY } = {},
  ) =>
    answerForPlayer(
      by,
      { requestId: id, playerId: player.id, canPlayDays },
      today,
    );

  describe("each Player's status", () => {
    it("lists the unanswered first, each group by name, with who was emailed", async () => {
      const al = await member("Al", "Moreno");
      const bev = await member("Bev", "Castillo");
      const zoe = await member("Zoe", "Adams");
      await email(ron);
      await email(al);
      for (const player of [al, bev])
        await answerAvailabilityRequest(
          player.id,
          { requestId, canPlayDays: [SAT_9] },
          TODAY,
        );

      expect(await askedPlayers()).toEqual([
        {
          playerId: ron.id,
          name: "Ron Becker",
          hasAnswered: false,
          canPlayDays: [],
          isEmailed: true,
          hasOptedOut: false,
        },
        {
          playerId: zoe.id,
          name: "Zoe Adams",
          hasAnswered: false,
          canPlayDays: [],
          isEmailed: false,
          hasOptedOut: false,
        },
        {
          playerId: al.id,
          name: "Al Moreno",
          hasAnswered: true,
          canPlayDays: [SAT_9],
          isEmailed: true,
          hasOptedOut: false,
        },
        {
          playerId: bev.id,
          name: "Bev Castillo",
          hasAnswered: true,
          canPlayDays: [SAT_9],
          isEmailed: false,
          hasOptedOut: false,
        },
      ]);
    });

    it("counts only an email about this request", async () => {
      const later = await request();
      await email(ron);
      expect(await asked(ron)).toMatchObject({ isEmailed: true });
      expect(await asked(ron, later)).toMatchObject({ isEmailed: false });
    });

    it("is hidden from everyone but Platform Admins", async () => {
      expect((await view(ron.id)).askedPlayers).toBeNull();
      expect((await view(null)).askedPlayers).toBeNull();
    });
  });

  describe("answering for a Player", () => {
    it("saves their days and tells everyone who entered them", async () => {
      const dana = await fixtures.player({
        firstName: "Dana",
        lastName: "Whitfield",
        platformAdmin: true,
      });
      expect(await answerFor(ron, [SAT_9], { by: dana.id })).toEqual({
        ok: true,
      });

      expect(await readAvailabilities(ron.id)).toMatchObject([
        { canPlay: true, enteredByPlayerId: dana.id },
        { canPlay: false, enteredByPlayerId: dana.id },
      ]);
      const seen = await view((await fixtures.player()).id);
      expect(seen.days[0].canPlay).toEqual([
        {
          playerId: ron.id,
          name: "Ron Becker",
          enteredBy: "Dana Whitfield",
        },
      ]);
      expect(await asked(ron)).toMatchObject({ hasAnswered: true });
    });

    it("works for a past Guest", async () => {
      const guest = await pastGuest();
      expect(await answerFor(guest, [SUN_10])).toEqual({ ok: true });
      expect(await asked(guest)).toMatchObject({ canPlayDays: [SUN_10] });
    });

    it("gives way to the Player's own later answer", async () => {
      await answerFor(ron, [SAT_9]);
      await answerAvailabilityRequest(
        ron.id,
        { requestId, canPlayDays: [SUN_10] },
        TODAY,
      );
      expect((await view(ron.id)).days.map((day) => day.canPlay)).toEqual([
        [],
        [{ playerId: ron.id, name: "Ron Becker", enteredBy: null }],
      ]);
    });

    it("refuses a Player who isn't a Platform Admin, even for themselves", async () => {
      const al = await member("Al", "Moreno");
      for (const by of [al.id, ron.id])
        expect(await answerFor(ron, [SAT_9], { by })).toEqual({
          ok: false,
          error: "Only Platform Admins can answer for another Player.",
        });
      expect(await readAvailabilities(ron.id)).toEqual([]);
    });

    it("refuses a Player who isn't asked", async () => {
      const stranger = await fixtures.player();
      expect(await answerFor(stranger, [SAT_9])).toEqual({
        ok: false,
        error: "Only this Club's Club Members and past Guests can answer.",
      });
      expect(await readAvailabilities(stranger.id)).toEqual([]);
    });

    it("refuses an unknown request, a day not in it and a passed day", async () => {
      expect(await answerFor(ron, [], { id: requestId + 1 })).toEqual({
        ok: false,
        error: "Availability Request not found.",
      });
      expect(await answerFor(ron, ["2027-01-16"])).toEqual({
        ok: false,
        error: "That day isn't in this Availability Request.",
      });
      expect(
        await answerFor(ron, [SAT_9], { today: parseDateOnly(SUN_10) }),
      ).toEqual({
        ok: false,
        error: "That day has passed. Reload the page to see what's left.",
      });
      expect(await readAvailabilities(ron.id)).toEqual([]);
    });
  });

  describe("Don't email about Availability", () => {
    it("turns on and off again, and repeating either changes nothing", async () => {
      const al = await member("Al", "Moreno");
      await optOut(al, true);
      for (const hasOptedOut of [true, true, false, false]) {
        expect(await optOut(ron, hasOptedOut)).toEqual({ ok: true });
        expect(await asked(ron)).toMatchObject({ hasOptedOut });
        expect(await asked(al)).toMatchObject({ hasOptedOut: true });
      }
    });

    it("works for a past Guest", async () => {
      const guest = await pastGuest();
      expect(await optOut(guest, true)).toEqual({ ok: true });
      expect(await asked(guest)).toMatchObject({ hasOptedOut: true });
    });

    it("covers one Club", async () => {
      const first = { club, requestId };
      club = await fixtures.club();
      await fixtures.clubMember(club.id, ron.id);
      requestId = await request();
      await optOut(ron, true);
      await optOut(ron, true, { clubId: first.club.id });
      await optOut(ron, false);

      expect(await asked(ron)).toMatchObject({ hasOptedOut: false });
      ({ club, requestId } = first);
      expect(await asked(ron)).toMatchObject({ hasOptedOut: true });
    });

    it("leaves the Player able to see and answer the request", async () => {
      await optOut(ron, true);
      expect((await view(ron.id)).viewer).toMatchObject({ hasAnswered: false });
      expect(
        await answerAvailabilityRequest(
          ron.id,
          { requestId, canPlayDays: [SAT_9] },
          TODAY,
        ),
      ).toEqual({ ok: true });
      expect(await asked(ron)).toMatchObject({
        hasAnswered: true,
        hasOptedOut: true,
      });
    });

    it("refuses a Player who isn't a Platform Admin, on or off", async () => {
      const refused = {
        ok: false,
        error:
          "Only Platform Admins can change who is emailed about Availability.",
      };
      expect(await optOut(ron, true, { by: ron.id })).toEqual(refused);
      expect(await asked(ron)).toMatchObject({ hasOptedOut: false });
      await optOut(ron, true);
      expect(await optOut(ron, false, { by: ron.id })).toEqual(refused);
      expect(await asked(ron)).toMatchObject({ hasOptedOut: true });
    });

    it("refuses a Player who isn't asked", async () => {
      expect(await optOut(await fixtures.player(), true)).toEqual({
        ok: false,
        error:
          "Only this Club's Club Members and past Guests are emailed about Availability.",
      });
    });
  });
});
