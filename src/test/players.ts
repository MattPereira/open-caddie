import { db } from "@/db";
import { players } from "@/db/schema";
import { auth } from "@/lib/auth/better-auth";
import type { Browser } from "./browser";

export async function insertPlayer(
  email: string | null,
  { isEmailVerified = false } = {},
) {
  const [player] = await db
    .insert(players)
    .values({ email, firstName: "Pat", lastName: "Player", isEmailVerified })
    .returning({ id: players.id });
  return player.id;
}

export async function signedInPlayerId(browser: Browser) {
  const session = await auth.api.getSession({ headers: browser.headers() });
  return session?.user.id ?? null;
}
