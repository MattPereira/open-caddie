import { generateRandomString } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { authVerifications, players } from "@/db/schema";
import { normalizeEmail } from "@/modules/players";
import { hasPlayerWithEmail } from "@/modules/players/server";
import { SIGN_IN_LINK_SECONDS } from "./lifetimes";

async function hashTokenAsMagicLink(token: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Buffer.from(hash).toString("base64url");
}

type SignInLinkResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

export async function createSignInLink({
  playerId,
  origin,
}: {
  playerId: string;
  origin: string;
}): Promise<SignInLinkResult> {
  const [player] = await db
    .select({ email: players.email })
    .from(players)
    .where(eq(players.id, playerId))
    .limit(1);

  if (!player) {
    return { ok: false, error: "That player no longer exists." };
  }

  const email = player.email && normalizeEmail(player.email);
  if (!email) {
    return { ok: false, error: "That player needs an email address first." };
  }

  return mintLink(email, origin);
}

/** @internal For local and CI sign-in (`pnpm db:sign-in`), where there is no inbox. */
export async function createSignInLinkForEmail({
  email,
  origin,
}: {
  email: string;
  origin: string;
}): Promise<SignInLinkResult> {
  const normalized = normalizeEmail(email);
  if (!(await hasPlayerWithEmail(normalized))) {
    return { ok: false, error: `No Player has the email ${normalized}.` };
  }

  return mintLink(normalized, origin);
}

export async function mintSignInToken(
  email: string,
  lifetimeSeconds: number,
): Promise<string> {
  const token = generateRandomString(32, "a-z", "A-Z");
  await db.insert(authVerifications).values({
    identifier: `magic-link:${await hashTokenAsMagicLink(token)}`,
    value: JSON.stringify({ type: "magic-link", email: normalizeEmail(email) }),
    expiresAt: new Date(Date.now() + lifetimeSeconds * 1000),
  });
  return token;
}

async function mintLink(
  email: string,
  origin: string,
): Promise<SignInLinkResult> {
  if (!process.env.AUTH_SECRET) {
    return { ok: false, error: "AUTH_SECRET is not set." };
  }

  const token = await mintSignInToken(email, SIGN_IN_LINK_SECONDS);

  const url = new URL("/api/auth/magic-link/verify", origin);
  url.searchParams.set("token", token);
  url.searchParams.set("callbackURL", "/");
  url.searchParams.set("errorCallbackURL", "/login");

  return { ok: true, url: url.toString() };
}
