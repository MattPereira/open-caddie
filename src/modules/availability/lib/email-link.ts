import { readSession } from "@/lib/auth/session";
import { spendSignInLink } from "@/lib/auth/spend-sign-in-link";
import { findAvailabilityPath } from "./requests";

const REQUEST_ID = /^[1-9]\d{0,8}$/;

type EmailLinkVisit =
  | { kind: "askToContinue" }
  | { kind: "goTo"; path: string }
  | { kind: "notFound" };

export async function getEmailLinkVisit(
  request: string,
  headers: Headers,
): Promise<EmailLinkVisit> {
  const requestId = parseRequestId(request);
  if (!requestId) return { kind: "notFound" };
  if (!(await isSignedIn(headers))) return { kind: "askToContinue" };
  const path = await findAvailabilityPath(requestId);
  return path ? { kind: "goTo", path } : { kind: "notFound" };
}

export async function continueFromEmailLink(
  { request, token }: { request: string; token: string },
  headers: Headers,
): Promise<string | null> {
  const requestId = parseRequestId(request);
  if (!requestId) return null;
  const path = await findAvailabilityPath(requestId);
  if (!path || (await isSignedIn(headers))) return path;
  return spendSignInLink({ token, returnTo: path, headers });
}

function parseRequestId(request: string) {
  return REQUEST_ID.test(request) ? Number(request) : null;
}

async function isSignedIn(headers: Headers) {
  const session = await readSession(headers);
  return Boolean(session?.user.id);
}
