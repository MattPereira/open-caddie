import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { and, eq } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getOAuthState,
  getSessionFromCtx,
} from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { lastLoginMethod } from "better-auth/plugins";
import { admin } from "better-auth/plugins/admin";
import { emailOTP } from "better-auth/plugins/email-otp";
import { magicLink } from "better-auth/plugins/magic-link";
import { oneTap } from "better-auth/plugins/one-tap";
import { db } from "@/db";
import {
  authAccounts,
  authPasskeys,
  authRateLimits,
  authSessions,
  authVerifications,
  players,
} from "@/db/schema";
import { PLATFORM_ADMIN_ROLE, normalizeEmail } from "@/modules/players";
import {
  DAY_SECONDS,
  SESSION_SECONDS,
  SIGN_IN_CODE_SECONDS,
  SIGN_IN_LINK_SECONDS,
  VIEW_AS_PLAYER_SECONDS,
} from "./lifetimes";
import { GOOGLE_EMAIL_NOT_VERIFIED_CODE } from "./google-email-not-verified";
import { LAST_SIGN_IN_METHOD_COOKIE } from "./last-sign-in-method";
import { NOT_A_PLAYER_CODE } from "./not-a-player";
import { ONE_TAP_PATH } from "./one-tap-path";
import { RATE_LIMIT_RULES, limitServerCall } from "./rate-limit";
import { sendSignInEmail } from "./sign-in-email";
import {
  SIGNED_OUT_COOKIE,
  SIGNED_OUT_COOKIE_ATTRIBUTES,
} from "./signed-out-cookie";

const COOKIE_CACHE_SECONDS = 5 * 60;

function trustedHosts() {
  const { VERCEL_PROJECT_PRODUCTION_URL, VERCEL_BRANCH_URL, VERCEL_URL } =
    process.env;
  return [
    VERCEL_PROJECT_PRODUCTION_URL,
    VERCEL_BRANCH_URL,
    VERCEL_URL,
    "localhost:*",
  ].filter((host): host is string => Boolean(host));
}

const ANY_ORIGIN = "http://localhost";

type GoogleRedirect = NonNullable<Awaited<ReturnType<typeof getOAuthState>>>;

type GoogleRefusal = { code: string; message: string; email: string };

function refusedGoogleRedirect(
  { errorURL }: GoogleRedirect,
  { code, email }: GoogleRefusal,
) {
  const login = new URLSearchParams(
    errorURL && URL.parse(errorURL, ANY_ORIGIN)?.search,
  );
  login.set("error", code);
  login.set("email", email);
  return new APIError(
    "FOUND",
    undefined,
    new Headers({ location: `/login?${login}` }),
  );
}

async function isPlayerEmail(email: string) {
  const [player] = await db
    .select({ id: players.id })
    .from(players)
    .where(eq(players.email, email))
    .limit(1);
  return player !== undefined;
}

async function isLinkedGoogleAccount(googleId: string) {
  const [account] = await db
    .select({ id: authAccounts.id })
    .from(authAccounts)
    .where(
      and(
        eq(authAccounts.providerId, "google"),
        eq(authAccounts.accountId, googleId),
      ),
    )
    .limit(1);
  return account !== undefined;
}

type GoogleProfile = {
  sub: string;
  email?: string;
  email_verified?: boolean;
};

async function googleRefusal(
  profile: GoogleProfile,
): Promise<GoogleRefusal | null> {
  if (await isLinkedGoogleAccount(profile.sub)) return null;
  const email = normalizeEmail(profile.email ?? "");
  if (!(await isPlayerEmail(email))) {
    return {
      code: NOT_A_PLAYER_CODE,
      message: "No Player has this Google account.",
      email,
    };
  }
  if (profile.email_verified !== true) {
    return {
      code: GOOGLE_EMAIL_NOT_VERIFIED_CODE,
      message: "Google hasn't verified this account's email.",
      email,
    };
  }
  return null;
}

async function refuseUnlessPlayer(profile: GoogleProfile) {
  const refusal = await googleRefusal(profile);
  if (!refusal) return {};
  const redirect = await getOAuthState();
  throw redirect
    ? refusedGoogleRedirect(redirect, refusal)
    : new APIError("FORBIDDEN", refusal);
}

async function sendSignInEmailToPlayer(
  { email, url }: { email: string; url: string },
  { headers }: { headers?: HeadersInit } = {},
): Promise<void> {
  if (!(await isPlayerEmail(normalizeEmail(email)))) return;
  const code = await auth.api.createVerificationOTP({
    body: { email, type: "sign-in" },
    headers,
  });
  await sendSignInEmail({ to: email, url, code });
}

async function sendNoCodeOnItsOwn() {}

const CODE_PATHS_OUTSIDE_THE_SIGN_IN_EMAIL = [
  "/email-otp/send-verification-otp",
  "/email-otp/check-verification-otp",
  "/email-otp/verify-email",
  "/email-otp/request-password-reset",
  "/forget-password/email-otp",
  "/email-otp/reset-password",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
];

const FRESH_SESSION_PATHS = ["/list-sessions", "/unlink-account"];

const PLAYER_WRITES_OUTSIDE_THE_PLAYERS_MODULE = ["/update-user"];

const OPEN_PLUGIN_PATHS = {
  admin: new Set(["/admin/impersonate-user", "/admin/stop-impersonating"]),
  passkey: new Set([
    "/passkey/generate-register-options",
    "/passkey/verify-registration",
    "/passkey/generate-authenticate-options",
    "/passkey/verify-authentication",
  ]),
  "one-tap": new Set([ONE_TAP_PATH]),
};

const PATHS_REFUSED_WHILE_IMPERSONATING = new Set([
  "/admin/impersonate-user",
  "/passkey/generate-register-options",
  "/passkey/verify-registration",
  "/link-social",
  ONE_TAP_PATH,
]);

type AuthContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

function refuseUnopenedPluginPaths(ctx: AuthContext) {
  for (const [plugin, openPaths] of Object.entries(OPEN_PLUGIN_PATHS)) {
    if (ctx.path.startsWith(`/${plugin}/`) && !openPaths.has(ctx.path)) {
      throw new APIError("FORBIDDEN", {
        message: `Open Caddie doesn't use this ${plugin} endpoint.`,
      });
    }
  }
}

async function refuseWhileImpersonating(ctx: AuthContext) {
  if (!PATHS_REFUSED_WHILE_IMPERSONATING.has(ctx.path)) return;
  const current = await getSessionFromCtx(ctx);
  if (current?.session.impersonatedBy) {
    throw new APIError("FORBIDDEN", {
      message: "You can't do this while viewing the app as a Player.",
    });
  }
}

const refuseEndpoints = createAuthMiddleware(async (ctx) => {
  refuseUnopenedPluginPaths(ctx);
  await refuseWhileImpersonating(ctx);
  await limitServerCall(ctx);
});

async function endImpersonationOfPlatformAdmin(ctx: AuthContext) {
  const current = ctx.context.session;
  if (
    ctx.path === "/get-session" &&
    current?.session.impersonatedBy &&
    current.user.role === PLATFORM_ADMIN_ROLE
  ) {
    await ctx.context.internalAdapter.deleteSession(current.session.token);
    return ctx.json(null);
  }
}

async function endImpersonatorsOwnSession(ctx: AuthContext) {
  const { name, attributes } = ctx.context.createAuthCookie("admin_session");
  const kept = await ctx.getSignedCookie(name, ctx.context.secret);
  if (!kept) return;
  const [token] = kept.split(":");
  await ctx.context.internalAdapter.deleteSession(token);
  ctx.setCookie(name, "", { ...attributes, maxAge: 0 });
}

function neverCachedWhileImpersonating(session: Record<string, unknown>) {
  return session.impersonatedBy ? crypto.randomUUID() : "1";
}

const followSession = createAuthMiddleware(async (ctx) => {
  if (ctx.path === "/sign-out") {
    await endImpersonatorsOwnSession(ctx);
    ctx.setCookie(SIGNED_OUT_COOKIE, "1", SIGNED_OUT_COOKIE_ATTRIBUTES);
  } else if (ctx.context.newSession) {
    ctx.setCookie(SIGNED_OUT_COOKIE, "", {
      ...SIGNED_OUT_COOKIE_ATTRIBUTES,
      maxAge: 0,
    });
  }
  return endImpersonationOfPlatformAdmin(ctx);
});

export const auth = betterAuth({
  baseURL: process.env.AUTH_URL || { allowedHosts: trustedHosts() },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: players,
      account: authAccounts,
      session: authSessions,
      verification: authVerifications,
      passkey: authPasskeys,
      rateLimit: authRateLimits,
    },
  }),
  user: {
    fields: { emailVerified: "isEmailVerified" },
    additionalFields: {
      username: { type: "string", required: false, input: false },
      firstName: { type: "string", required: false, input: false },
      lastName: { type: "string", required: false, input: false },
    },
  },
  session: {
    expiresIn: SESSION_SECONDS,
    updateAge: DAY_SECONDS,
    freshAge: 0,
    cookieCache: {
      enabled: true,
      maxAge: COOKIE_CACHE_SECONDS,
      version: neverCachedWhileImpersonating,
    },
  },
  databaseHooks: {
    session: {
      update: {
        before: async (_changes, ctx) => {
          const current = ctx?.context.session?.session;
          if (!current?.impersonatedBy) return;
          return { data: { expiresAt: current.expiresAt } };
        },
      },
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      requireLocalEmailVerified: false,
    },
  },
  advanced: {
    database: { generateId: "uuid" },
    useSecureCookies: Boolean(process.env.VERCEL),
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: RATE_LIMIT_RULES,
  },
  disabledPaths: [
    ...CODE_PATHS_OUTSIDE_THE_SIGN_IN_EMAIL,
    ...FRESH_SESSION_PATHS,
    ...PLAYER_WRITES_OUTSIDE_THE_PLAYERS_MODULE,
  ],
  socialProviders: {
    google: {
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
      disableSignUp: true,
      mapProfileToUser: refuseUnlessPlayer,
    },
  },
  hooks: { before: refuseEndpoints, after: followSession },
  plugins: [
    magicLink({
      disableSignUp: true,
      expiresIn: SIGN_IN_LINK_SECONDS,
      storeToken: "hashed",
      sendMagicLink: sendSignInEmailToPlayer,
    }),
    emailOTP({
      disableSignUp: true,
      expiresIn: SIGN_IN_CODE_SECONDS,
      allowedAttempts: 3,
      storeOTP: "hashed",
      sendVerificationOTP: sendNoCodeOnItsOwn,
    }),
    lastLoginMethod({
      cookieName: LAST_SIGN_IN_METHOD_COOKIE,
      maxAge: SESSION_SECONDS,
    }),
    admin({
      adminRoles: [PLATFORM_ADMIN_ROLE],
      impersonationSessionDuration: VIEW_AS_PLAYER_SECONDS,
    }),
    passkey({
      rpName: "Open Caddie",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    }),
    oneTap({ disableSignUp: true }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
