import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { and, eq } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getOAuthState } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { lastLoginMethod } from "better-auth/plugins";
import { admin } from "better-auth/plugins/admin";
import { emailOTP } from "better-auth/plugins/email-otp";
import { magicLink } from "better-auth/plugins/magic-link";
import { db } from "@/db";
import {
  authAccounts,
  authPasskeys,
  authSessions,
  authVerifications,
  players,
} from "@/db/schema";
import { normalizeEmail } from "@/modules/players";
import {
  DAY_SECONDS,
  SESSION_SECONDS,
  SIGN_IN_CODE_SECONDS,
  SIGN_IN_LINK_SECONDS,
} from "./lifetimes";
import { LAST_SIGN_IN_METHOD_COOKIE } from "./last-sign-in-method";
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

async function loginParamsOfSignIn() {
  const errorURL = (await getOAuthState())?.errorURL;
  return new URLSearchParams(
    errorURL && URL.parse(errorURL, ANY_ORIGIN)?.search,
  );
}

async function refusedGoogleSignIn(email: string) {
  const login = await loginParamsOfSignIn();
  login.set("error", "AccessDenied");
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

async function refuseUnlessPlayer(profile: { sub: string; email?: string }) {
  if (await isLinkedGoogleAccount(profile.sub)) return {};
  const email = normalizeEmail(profile.email ?? "");
  if (!email || !(await isPlayerEmail(email))) {
    throw await refusedGoogleSignIn(email);
  }
  return {};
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

const OPEN_PLUGIN_PATHS = {
  admin: new Set<string>(),
  passkey: new Set([
    "/passkey/generate-register-options",
    "/passkey/verify-registration",
    "/passkey/generate-authenticate-options",
    "/passkey/verify-authentication",
  ]),
};

const refuseUnopenedPluginPaths = createAuthMiddleware(async (ctx) => {
  for (const [plugin, openPaths] of Object.entries(OPEN_PLUGIN_PATHS)) {
    if (ctx.path.startsWith(`/${plugin}/`) && !openPaths.has(ctx.path)) {
      throw new APIError("FORBIDDEN", {
        message: `Open Caddie doesn't use this ${plugin} endpoint.`,
      });
    }
  }
});

const trackSignedOut = createAuthMiddleware(async (ctx) => {
  if (ctx.path === "/sign-out") {
    ctx.setCookie(SIGNED_OUT_COOKIE, "1", SIGNED_OUT_COOKIE_ATTRIBUTES);
  } else if (ctx.context.newSession) {
    ctx.setCookie(SIGNED_OUT_COOKIE, "", {
      ...SIGNED_OUT_COOKIE_ATTRIBUTES,
      maxAge: 0,
    });
  }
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
    },
  }),
  user: {
    fields: { emailVerified: "isEmailVerified" },
    additionalFields: {
      username: { type: "string", required: false, input: false },
      firstName: { type: "string", required: false, input: false },
      lastName: { type: "string", required: false, input: false },
      isPlatformAdmin: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
    },
  },
  session: {
    expiresIn: SESSION_SECONDS,
    updateAge: DAY_SECONDS,
    freshAge: 0,
    cookieCache: { enabled: true, maxAge: COOKIE_CACHE_SECONDS },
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
  rateLimit: { enabled: false },
  disabledPaths: [
    ...CODE_PATHS_OUTSIDE_THE_SIGN_IN_EMAIL,
    ...FRESH_SESSION_PATHS,
  ],
  socialProviders: {
    google: {
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
      disableSignUp: true,
      mapProfileToUser: refuseUnlessPlayer,
    },
  },
  hooks: { before: refuseUnopenedPluginPaths, after: trackSignedOut },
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
    admin({ adminRoles: ["admin"] }),
    passkey({
      rpName: "Open Caddie",
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
