import { beforeEach, describe, expect, it, vi } from "vitest";

import { parseDateOnly } from "@/lib/dates";
import { TEST_ORIGIN } from "@/test/browser";
import {
  readAvailabilityEmails,
  readAvailabilityRequests,
  readSignInTokens,
  storeEmailUnchecked,
} from "@/test/db/seed";
import { createFixtures } from "@/test/fixtures";
import { insertPlayer } from "@/test/players";
import {
  emailPlayersNotYetEmailed,
  getAvailabilitySendPlan,
  remindUnansweredPlayers,
  sendAvailabilityRequest,
  setAvailabilityEmailOptOut,
} from "../server";
import {
  SAT_9,
  SUN_10,
  TODAY,
  withAvailabilityFixtures,
} from "./availability-fixtures";

const DAY_MS = 24 * 60 * 60 * 1000;
const SENDING = { today: TODAY, origin: TEST_ORIGIN };
const QUOTA = "You have reached your daily email sending quota.";

type Posted = {
  from: string;
  to: string;
  reply_to: string;
  subject: string;
  text: string;
};

describe("Sending an Availability Request", () => {
  const fixtures = createFixtures();
  const { answer, clubMember } = withAvailabilityFixtures(fixtures);
  const fetch = vi.fn<typeof globalThis.fetch>();
  let club: Awaited<ReturnType<typeof fixtures.club>>;
  let adminId: string;
  let ron: Awaited<ReturnType<typeof fixtures.player>>;
  let al: Awaited<ReturnType<typeof fixtures.player>>;

  beforeEach(async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("AUTH_RESEND_KEY", "re_test_key");
    vi.stubGlobal("fetch", fetch);
    resendAccepts();
    club = await fixtures.club();
    adminId = await fixtures.admin();
    ron = await clubMember(club.id, "Ron", "Becker");
    al = await clubMember(club.id, "Al", "Moreno");
  });

  const postedIn = (call: number): Posted[] =>
    JSON.parse(String(fetch.mock.calls[call]?.[1]?.body));
  const lastPosted = () => postedIn(fetch.mock.calls.length - 1);
  const lastRecipients = () =>
    lastPosted()
      .map(({ to }) => to)
      .toSorted();
  const subjectsByRecipient = () =>
    Object.fromEntries(lastPosted().map(({ to, subject }) => [to, subject]));

  function resendAccepts({ except = [] as string[] } = {}) {
    fetch.mockImplementation(async (_url, init) => {
      const posted: Posted[] = JSON.parse(String(init?.body));
      return Response.json({
        data: posted
          .filter(({ to }) => !except.includes(to))
          .map(({ to }) => ({ id: `re_${to}` })),
        errors: posted.flatMap(({ to }, index) =>
          except.includes(to) ? [{ index, message: "Invalid `to`." }] : [],
        ),
      });
    });
  }
  const resendRefuses = (body = JSON.stringify({ message: QUOTA })) =>
    fetch.mockImplementation(async () => new Response(body, { status: 429 }));

  const send = (by = adminId, days = [SAT_9, SUN_10]) =>
    sendAvailabilityRequest(by, { clubId: club.id, days }, SENDING);
  async function requestId() {
    const [request] = await readAvailabilityRequests();
    return request.id;
  }
  const sentRows = async () =>
    (await readAvailabilityEmails()).toSorted((a, b) =>
      a.resendId.localeCompare(b.resendId),
    );
  const rowsFor = (...emailed: { id: string; email: string }[]) =>
    emailed
      .map(({ id, email }) => ({ playerId: id, resendId: `re_${email}` }))
      .toSorted((a, b) => a.resendId.localeCompare(b.resendId));
  const optOut = (playerId: string) =>
    setAvailabilityEmailOptOut(adminId, {
      clubId: club.id,
      playerId,
      hasOptedOut: true,
    });

  it("emails everyone asked in one batch and records each email", async () => {
    const result = await send();

    expect(result).toEqual({
      ok: true,
      path: `/clubs/${club.handle}/availability/${await requestId()}`,
      emailedCount: 2,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails/batch");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        Authorization: "Bearer re_test_key",
        "Content-Type": "application/json",
        "x-batch-validation": "permissive",
      },
    });
    expect(lastRecipients()).toEqual([al.email, ron.email].toSorted());
    expect(lastPosted().find(({ to }) => to === ron.email)).toMatchObject({
      from: `${club.name} <availability@login.opencaddie.app>`,
      reply_to: "admin@example.com",
      subject: "Which days can you play in January?",
      text: expect.stringMatching(/^Hi Ron,[^]*\n\nAdmin Fixture\n\n/),
    });
    expect(await sentRows()).toEqual(rowsFor(ron, al));
  });

  it("splits more Players than Resend takes at once into batches", async () => {
    await addMembers(99);

    expect(await send()).toMatchObject({ ok: true, emailedCount: 101 });

    expect(fetch).toHaveBeenCalledTimes(2);
    expect([postedIn(0).length, postedIn(1).length]).toEqual([100, 1]);
    expect(await sentRows()).toHaveLength(101);
  });

  it("keeps the first batch's records when Resend refuses the next", async () => {
    await addMembers(99);
    const accept = fetch.getMockImplementation();
    fetch.mockImplementation(async (url, init) =>
      fetch.mock.calls.length === 1 && accept
        ? accept(url, init)
        : Response.json({ message: QUOTA }, { status: 429 }),
    );

    expect(await send()).toMatchObject({
      ok: false,
      error: `1 of 101 emails weren't confirmed as sent. Resend's error: ${QUOTA}`,
    });
    expect(await sentRows()).toHaveLength(100);
  });

  async function addMembers(count: number) {
    for (let index = 0; index < count; index += 1)
      await fixtures.clubMember(
        club.id,
        await insertPlayer(`many-${index}@example.com`),
      );
  }

  it("gives a Player a one-time token for the request that lasts 7 days", async () => {
    await storeEmailUnchecked(ron.id, "Ron@Example.com");
    await optOut(al.id);
    const before = Date.now();
    await send();

    const link = new URL(
      /https?:\/\/\S+/.exec(lastPosted()[0].text)?.[0] ?? "",
    );
    expect(link.origin + link.pathname).toBe(
      `${TEST_ORIGIN}/availability/continue`,
    );
    expect(link.searchParams.get("request")).toBe(String(await requestId()));
    expect(link.searchParams.get("token")).toMatch(/^[a-zA-Z]{32}$/);
    const [stored, ...others] = await readSignInTokens();
    expect(others).toEqual([]);
    expect(JSON.parse(stored.value)).toEqual({
      type: "magic-link",
      email: "ron@example.com",
    });
    expect(stored.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 7 * DAY_MS,
    );
    expect(stored.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 7 * DAY_MS,
    );
  });

  it("gives a Platform Admin a plain link, with no token", async () => {
    await fixtures.clubMember(club.id, adminId);
    await optOut(ron.id);
    await optOut(al.id);
    await send();

    expect(lastRecipients()).toEqual(["admin@example.com"]);
    expect(lastPosted()[0].text).toContain(
      `Choose my days:\n${TEST_ORIGIN}/clubs/${club.handle}/availability/${await requestId()}\n`,
    );
    expect(await readSignInTokens()).toEqual([]);
  });

  it("skips Players who opted out or have no email, as the plan counts them", async () => {
    const zoe = await clubMember(club.id, "Zoe", "Adams");
    const bev = await clubMember(club.id, "Bev", "Castillo");
    const jon = await clubMember(club.id, "Jon", "Ram");
    await optOut(al.id);
    await optOut(bev.id);
    await optOut(jon.id);
    await storeEmailUnchecked(bev.id, null);
    await storeEmailUnchecked(zoe.id, " ");
    const max = await clubMember(club.id, "Max", "Power");
    await storeEmailUnchecked(max.id, null);

    const plan = await getAvailabilitySendPlan(adminId, club.id, TODAY);
    expect(plan).toMatchObject({
      emailedCount: 1,
      optedOutCount: 3,
      noEmailCount: 2,
    });
    expect(plan?.days).toHaveLength(8);
    expect(plan?.days[0]).toBe(SAT_9);
    await send();
    expect(lastRecipients()).toEqual([ron.email]);
    expect(await sentRows()).toEqual(rowsFor(ron));
  });

  it("posts nothing when nobody can be emailed, and still saves the request", async () => {
    await optOut(ron.id);
    await optOut(al.id);
    expect(await send()).toMatchObject({ ok: true, emailedCount: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect(await readAvailabilityRequests()).toHaveLength(1);
  });

  it("keeps the request when Resend refuses, and Try again emails everyone", async () => {
    resendRefuses();
    const refused = await send();

    const id = await requestId();
    const path = `/clubs/${club.handle}/availability/${id}`;
    expect(refused).toEqual({
      ok: false,
      error: `2 of 2 emails weren't confirmed as sent. Resend's error: ${QUOTA}`,
      savedRequest: { id, path },
    });
    expect(await sentRows()).toEqual([]);

    resendAccepts();
    expect(await emailPlayersNotYetEmailed(adminId, id, SENDING)).toEqual({
      ok: true,
      path,
      emailedCount: 2,
    });
    expect(Object.values(subjectsByRecipient())).toEqual([
      "Which days can you play in January?",
      "Which days can you play in January?",
    ]);
    expect(await sentRows()).toEqual(rowsFor(ron, al));
    expect(await readAvailabilityRequests()).toHaveLength(1);
  });

  it("records only the accepted emails, and Try again emails only the refused", async () => {
    const zoe = await clubMember(club.id, "Zoe", "Adams");
    resendAccepts({ except: [ron.email, zoe.email] });
    expect(await send()).toMatchObject({
      ok: false,
      error:
        "2 of 3 emails weren't confirmed as sent. Resend's error: Invalid `to`.",
    });
    expect(await sentRows()).toEqual(rowsFor(al));

    resendAccepts();
    await emailPlayersNotYetEmailed(adminId, await requestId(), SENDING);
    expect(lastRecipients()).toEqual([ron.email, zoe.email].toSorted());
    expect(await sentRows()).toEqual(rowsFor(ron, al, zoe));
  });

  it("shows each different reason once, within a batch and across batches", async () => {
    await addMembers(99);
    fetch.mockImplementation(async (_url, init) => {
      if (fetch.mock.calls.length > 1)
        return Response.json({ message: QUOTA }, { status: 429 });
      const posted: Posted[] = JSON.parse(String(init?.body));
      return Response.json({
        data: posted.slice(3).map(({ to }) => ({ id: `re_${to}` })),
        errors: ["Bad.", "Worse.", "Bad."].map((message, index) => ({
          index,
          message,
        })),
      });
    });

    expect(await send()).toMatchObject({
      error: `4 of 101 emails weren't confirmed as sent. Resend's error: Bad. Worse. Resend's error: ${QUOTA}`,
    });
    expect(await sentRows()).toHaveLength(97);
  });

  it("shows a refusal that isn't JSON as Resend wrote it", async () => {
    resendRefuses("Bad gateway");
    expect(await send()).toMatchObject({
      error:
        "2 of 2 emails weren't confirmed as sent. Resend's error: Bad gateway",
    });
  });

  it("offers Try again when Resend can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetch.mockRejectedValue(new TypeError("fetch failed"));
    expect(await send()).toEqual({
      ok: false,
      error:
        "2 of 2 emails weren't confirmed as sent. We couldn't reach Resend.",
      savedRequest: expect.objectContaining({ id: await requestId() }),
    });
    expect(await sentRows()).toEqual([]);
  });

  it.each(["<html>", JSON.stringify({ sent: true })])(
    "keeps the first batch's records and offers Try again when the next answer is %s",
    async (body) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await addMembers(99);
      const accept = fetch.getMockImplementation();
      fetch.mockImplementation(async (url, init) =>
        fetch.mock.calls.length === 1 && accept
          ? accept(url, init)
          : new Response(body),
      );

      expect(await send()).toEqual({
        ok: false,
        error:
          "1 of 101 emails weren't confirmed as sent. We couldn't read Resend's answer, so these emails may have arrived.",
        savedRequest: expect.objectContaining({ id: await requestId() }),
      });
      expect(await sentRows()).toHaveLength(100);
    },
  );

  it("refuses an empty list and saves nothing", async () => {
    expect(await send(adminId, [])).toEqual({
      ok: false,
      error: "Pick at least one day.",
    });
    expect(await readAvailabilityRequests()).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a sender with no email to reply to, saving nothing", async () => {
    for (const email of [null, " "]) {
      await storeEmailUnchecked(adminId, email);
      expect(await send()).toEqual({
        ok: false,
        error: "You need an email address first, so Players can reply to you.",
      });
    }
    expect(await readAvailabilityRequests()).toEqual([]);
  });

  describe("the reminder", () => {
    const remind = async (by = adminId, today = TODAY) =>
      remindUnansweredPlayers(by, await requestId(), { ...SENDING, today });

    it("goes to those who haven't answered, with Reminder only for those emailed before", async () => {
      const bev = await clubMember(club.id, "Bev", "Castillo");
      const noEmail = await clubMember(club.id, "Jon", "Ram");
      await send();
      await answer(al, await requestId(), [SAT_9]);
      await optOut(bev.id);
      await storeEmailUnchecked(noEmail.id, null);
      const joinedLater = await clubMember(club.id, "Zoe", "Adams");

      expect(await remind()).toMatchObject({ ok: true, emailedCount: 2 });

      expect(subjectsByRecipient()).toEqual({
        [ron.email]: "Reminder: Which days can you play in January?",
        [joinedLater.email]: "Which days can you play in January?",
      });
    });

    it("carries a fresh token and is recorded as another email", async () => {
      await optOut(al.id);
      await send();
      await remind();

      expect(postedIn(0)[0].text).not.toBe(postedIn(1)[0].text);
      expect(await readSignInTokens()).toHaveLength(2);
      expect(await sentRows()).toEqual(rowsFor(ron, ron));
    });

    it("names only the months still to come", async () => {
      await send(adminId, ["2027-01-31", "2027-02-06"]);
      await remind(adminId, parseDateOnly("2027-02-01"));
      expect(subjectsByRecipient()[ron.email]).toBe(
        "Reminder: Which days can you play in February?",
      );
    });

    it("is signed by whoever presses it, and replies reach them", async () => {
      await send();
      const dana = await fixtures.player({
        platformAdmin: true,
        firstName: "Dana",
        lastName: "Cole",
      });
      await remind(dana.id);
      expect(lastPosted()[0]).toMatchObject({
        reply_to: dana.email,
        text: expect.stringContaining("\n\nDana Cole\n\n"),
      });
    });

    it("refuses once the days have passed, and an unknown request", async () => {
      await send();
      fetch.mockClear();
      expect(await remind(adminId, parseDateOnly("2027-01-11"))).toEqual({
        ok: false,
        error: "This request's days have passed.",
      });
      expect(
        await remindUnansweredPlayers(
          adminId,
          (await requestId()) + 1,
          SENDING,
        ),
      ).toEqual({ ok: false, error: "Availability Request not found." });
      expect(fetch).not.toHaveBeenCalled();
    });
  });

  it("refuses a Player who isn't a Platform Admin, emailing nobody", async () => {
    const onlyAdminsSend = {
      ok: false,
      error: "Only Platform Admins can send Availability Requests.",
    };
    expect(await send(ron.id)).toEqual(onlyAdminsSend);
    expect(await readAvailabilityRequests()).toEqual([]);
    expect(await getAvailabilitySendPlan(ron.id, club.id, TODAY)).toBeNull();

    await send();
    fetch.mockClear();
    expect(
      await emailPlayersNotYetEmailed(ron.id, await requestId(), SENDING),
    ).toEqual(onlyAdminsSend);
    expect(
      await remindUnansweredPlayers(ron.id, await requestId(), SENDING),
    ).toEqual({
      ok: false,
      error: "Only Platform Admins can remind Players about Availability.",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["preview", "development", undefined])(
    "posts nothing when the deployment is %s, logging the email and recording it as not sent",
    async (deployment) => {
      vi.stubEnv("VERCEL_ENV", deployment);
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      await optOut(al.id);

      expect(await send()).toMatchObject({ ok: true, emailedCount: 1 });

      expect(fetch).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledTimes(1);
      const logged = String(log.mock.calls[0][0]);
      for (const line of [
        `To: ${ron.email}`,
        "Subject: Which days can you play in January?",
        "/availability/continue?token=",
      ])
        expect(logged).toContain(line);
      expect(await sentRows()).toEqual([
        {
          playerId: ron.id,
          resendId: expect.stringMatching(/^not-sent-[\da-f-]{36}$/),
        },
      ]);
    },
  );
});
