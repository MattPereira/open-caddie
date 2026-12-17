import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { normalizeEmail, sessionTokenClaims } from "@/modules/players";

const LONGEST_COOKIE_AGE = 400 * 24 * 60 * 60;
const SIGNED_OUT_COOKIE = "signed-out";

export const { handlers, signIn, signOut, auth, unstable_update } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "jwt", maxAge: LONGEST_COOKIE_AGE },
  providers: [
    Google({
      allowDangerousEmailAccountLinking: true,
    }),
    Resend({
      from: "auth@login.opencaddie.app",
    }),
  ],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  events: {
    async signIn() {
      (await cookies()).delete(SIGNED_OUT_COOKIE);
    },
    async signOut() {
      (await cookies()).set(SIGNED_OUT_COOKIE, "1", {
        maxAge: LONGEST_COOKIE_AGE,
        httpOnly: true,
        sameSite: "lax",
      });
    },
  },
  callbacks: {
    async signIn({ user }) {
      const email = user.email && normalizeEmail(user.email);
      if (!email) return "/login?error=AccessDenied";
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (existing) return true;
      return `/login?error=AccessDenied&email=${encodeURIComponent(email)}`;
    },
    async jwt({ token, user, trigger, session }) {
      const restoredAfterSignOut =
        !user && (await cookies()).has(SIGNED_OUT_COOKIE);
      if (restoredAfterSignOut) return null;
      return sessionTokenClaims({
        token,
        player: user,
        update: trigger === "update" ? session?.user : undefined,
      });
    },
    session({ session, token }) {
      return {
        expires: session.expires,
        user: {
          id: token.id as string,
          username: token.username as string | null,
          firstName: token.firstName as string | null,
          lastName: token.lastName as string | null,
          isPlatformAdmin: token.isPlatformAdmin === true,
        },
      };
    },
  },
});
