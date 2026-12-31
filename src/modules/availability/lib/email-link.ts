import { eq } from "drizzle-orm";

import { db } from "@/db";
import { availabilityRequests, clubs } from "@/db/schema";
import { readSession } from "@/lib/auth/session";
import { spendSignInLink } from "@/lib/auth/spend-sign-in-link";

const REQUEST_ID = /^[1-9]\d{0,8}$/;

type EmailLinkVisit =
  | { kind: "askToContinue" }
  | { kind: "goTo"; path: string }
  | { kind: "notFound" };

export async function getEmailLinkVisit(
  request: string,
  headers: Headers,
): Promise<EmailLinkVisit> {
  if (!isRequestId(request)) return { kind: "notFound" };
  if (!(await isSignedIn(headers))) return { kind: "askToContinue" };
  const path = await availabilityPath(request);
  return path ? { kind: "goTo", path } : { kind: "notFound" };
}

export async function continueFromEmailLink(
  { request, token }: { request: string; token: string },
  headers: Headers,
): Promise<string | null> {
  if (!isRequestId(request)) return null;
  const path = await availabilityPath(request);
  if (!path || (await isSignedIn(headers))) return path;
  return spendSignInLink({ token, returnTo: path, headers });
}

function isRequestId(request: string) {
  return REQUEST_ID.test(request);
}

async function isSignedIn(headers: Headers) {
  const session = await readSession(headers);
  return Boolean(session?.user.id);
}

async function availabilityPath(request: string) {
  const [found] = await db
    .select({ id: availabilityRequests.id, handle: clubs.handle })
    .from(availabilityRequests)
    .innerJoin(clubs, eq(clubs.id, availabilityRequests.clubId))
    .where(eq(availabilityRequests.id, Number(request)))
    .limit(1);
  return found ? `/clubs/${found.handle}/availability/${found.id}` : null;
}
