import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import { authSessions, authVerifications, players } from "@/db/schema";
import { startOfTodayIn } from "@/lib/dates";
import {
  continueFromEmailLink,
  createAvailabilityRequest,
  getEmailLinkVisit,
} from "@/modules/availability/server";
import { TEST_ORIGIN, createBrowser } from "@/test/browser";
import { failSelects } from "@/test/db/faults";
import { createFixtures } from "@/test/fixtures";
import { linkOf, signedInAs } from "@/test/fixtures/sign-in";
import { auth } from "./better-auth";
import { createSignInLink } from "./sign-in-link";
import { spendSignInLink } from "./spend-sign-in-link";

const TODAY = startOfTodayIn("UTC", new Date("2027-01-05T12:00:00Z"));

describe("An Availability email's link", () => {
  const fixtures = createFixtures();
  let playerId: string;
  let link: { request: string; token: string };
  let availabilityPath: string;

  beforeEach(async () => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    const club = await fixtures.club();
    const created = await createAvailabilityRequest(
      await fixtures.admin(),
      { clubId: club.id, days: ["2027-01-09"] },
      TODAY,
    );
    if (!created.ok) throw new Error(created.error);
    playerId = (await fixtures.player()).id;
    link = { request: String(created.id), token: await newToken() };
    availabilityPath = `/clubs/${club.handle}/availability/${created.id}`;
  });

  async function newToken() {
    const url = linkOf(
      await createSignInLink({ playerId, origin: TEST_ORIGIN }),
    );
    return url.searchParams.get("token") ?? "";
  }

  const signedOut = () => createBrowser(auth.handler).headers();

  const unspentTokens = async () =>
    (await db.select().from(authVerifications)).length;

  const sessionsOf = (id: string) =>
    db.select().from(authSessions).where(eq(authSessions.userId, id));

  const loginWith = (error: string) =>
    `/login?${new URLSearchParams({ callbackUrl: availabilityPath, error })}`;

  it("asks a signed-out Player to continue, leaving the token unspent", async () => {
    expect(await getEmailLinkVisit(link.request, signedOut())).toEqual({
      kind: "askToContinue",
    });

    expect(await unspentTokens()).toBe(1);
    expect(await sessionsOf(playerId)).toEqual([]);
  });

  it("opens signed out without reading Postgres", async () => {
    failSelects();

    expect(await getEmailLinkVisit(link.request, signedOut())).toEqual({
      kind: "askToContinue",
    });
  });

  it("spends the token on Continue, signs the Player in and opens the Availability page", async () => {
    expect(await continueFromEmailLink(link, signedOut())).toBe(
      availabilityPath,
    );

    expect(await unspentTokens()).toBe(0);
    expect(await sessionsOf(playerId)).toHaveLength(1);
  });

  it("goes to sign-in, then the Availability page, on a second Continue", async () => {
    await continueFromEmailLink(link, signedOut());

    expect(await continueFromEmailLink(link, signedOut())).toBe(
      loginWith("INVALID_TOKEN"),
    );
    expect(await sessionsOf(playerId)).toHaveLength(1);
  });

  it("goes to sign-in, then the Availability page, once the token has expired", async () => {
    await db
      .update(authVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) });

    expect(await continueFromEmailLink(link, signedOut())).toBe(
      loginWith("INVALID_TOKEN"),
    );
    expect(await sessionsOf(playerId)).toEqual([]);
  });

  it("goes to sign-in when the token's Player is gone", async () => {
    await db.delete(players).where(eq(players.id, playerId));

    expect(await continueFromEmailLink(link, signedOut())).toBe(
      loginWith("new_user_signup_disabled"),
    );
  });

  it("asks a browser that keeps pressing Continue to wait", async () => {
    const headers = signedOut();
    const used = { ...link, token: "used" };
    for (let press = 0; press < 10; press += 1)
      await continueFromEmailLink(used, headers);

    expect(await continueFromEmailLink(link, headers)).toBe(
      loginWith("TOO_MANY_TRIES"),
    );
    expect(await unspentTokens()).toBe(1);
  });

  it("reports an outage as itself, not as too many tries", async () => {
    failSelects();

    await expect(
      spendSignInLink({
        token: link.token,
        returnTo: availabilityPath,
        headers: signedOut(),
      }),
    ).rejects.toThrow("db down");
  });

  it("asks to continue for a request with a long id", async () => {
    expect(await getEmailLinkVisit("123456789", signedOut())).toEqual({
      kind: "askToContinue",
    });
  });

  it("takes a signed-in request straight to the Availability page, token unspent", async () => {
    const browser = await signedInAs(playerId);

    expect(await getEmailLinkVisit(link.request, browser.headers())).toEqual({
      kind: "goTo",
      path: availabilityPath,
    });
    expect(await continueFromEmailLink(link, browser.headers())).toBe(
      availabilityPath,
    );
    expect(await unspentTokens()).toBe(1);
    expect(await sessionsOf(playerId)).toHaveLength(1);
  });

  it.each([
    "",
    "0",
    "-1",
    "1.5",
    "1abc",
    "//evil.test",
    "1/../../..",
    "9999999999",
  ])("leads nowhere when it names the request %j", async (request) => {
    expect(await getEmailLinkVisit(request, signedOut())).toEqual({
      kind: "notFound",
    });
    expect(
      await continueFromEmailLink({ ...link, request }, signedOut()),
    ).toBeNull();
    expect(await unspentTokens()).toBe(1);
  });

  it("leads nowhere when its request doesn't exist, token unspent", async () => {
    const request = "999999999";
    const browser = await signedInAs(playerId);

    expect(await getEmailLinkVisit(request, browser.headers())).toEqual({
      kind: "notFound",
    });
    expect(
      await continueFromEmailLink({ ...link, request }, signedOut()),
    ).toBeNull();
    expect(await unspentTokens()).toBe(1);
  });
});
