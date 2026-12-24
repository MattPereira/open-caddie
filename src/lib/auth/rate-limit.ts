import { APIError, getIP, type createAuthMiddleware } from "better-auth/api";
import { lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { authRateLimits } from "@/db/schema";
import { LIMITED_CODE, LIMITED_MESSAGE } from "./limited";

type AuthContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];
type Limit = { window: number; max: number };

export const LINK_PATH = "/magic-link/verify";
export const ONE_TAP_PATH = "/one-tap/callback";

const SIGN_IN_LIMITS = new Map<string, Limit>([
  ["/sign-in/magic-link", { window: 15 * 60, max: 5 }],
  ["/sign-in/email-otp", { window: 10 * 60, max: 10 }],
  [LINK_PATH, { window: 10 * 60, max: 10 }],
  [ONE_TAP_PATH, { window: 10 * 60, max: 10 }],
]);

export const RATE_LIMIT_RULES = {
  ...Object.fromEntries(SIGN_IN_LIMITS),
  "/get-session": false as const,
};

const BETTER_AUTH_KEY_WITHOUT_IP = "no-trusted-ip";

async function countTry(key: string, { window, max }: Limit) {
  const now = Date.now();
  const isOver = lte(authRateLimits.lastRequest, now - window * 1000);
  const counted = await db
    .insert(authRateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`case when ${isOver} then 1 else ${authRateLimits.count} + 1 end`,
        lastRequest: now,
      },
      setWhere: or(isOver, lt(authRateLimits.count, max)),
    })
    .returning({ key: authRateLimits.key });
  return counted.length > 0;
}

function isCountedByBetterAuth(ctx: AuthContext) {
  return "_flag" in ctx;
}

export async function limitServerCall(ctx: AuthContext) {
  const limit = SIGN_IN_LIMITS.get(ctx.path);
  if (!limit || isCountedByBetterAuth(ctx)) return;
  const ip =
    getIP(new Headers(ctx.headers), ctx.context.options) ??
    BETTER_AUTH_KEY_WITHOUT_IP;
  if (await countTry(`${ip}|${ctx.path}`, limit)) return;
  throw new APIError("TOO_MANY_REQUESTS", {
    code: LIMITED_CODE,
    message: LIMITED_MESSAGE,
  });
}

/** @internal For `pnpm db:sign-in`, which opens many links from one address. */
export async function clearRateLimits() {
  await db.delete(authRateLimits);
}
