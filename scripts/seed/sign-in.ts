import { config } from "dotenv";
import { readAgentServer } from "../dev/dev-agent-server";
import { requireLocalDatabase } from "./local";

const [who, devOrigin] = process.argv.slice(2);
if (!who) throw new Error("Usage: pnpm db:sign-in <email | admin>");

if (devOrigin) {
  config({
    path: [".env.development.local", ".env.local", ".env.development", ".env"],
    quiet: true,
  });
  const { DATABASE_URL, DATABASE_DRIVER, AUTH_URL, NEXTAUTH_URL } = process.env;
  if (!DATABASE_URL || DATABASE_DRIVER !== "node-postgres") {
    throw new Error("Auto sign-in requires local Postgres.");
  }
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(
      new URL(devOrigin).hostname,
    ) ||
    [AUTH_URL, NEXTAUTH_URL].some(
      (url) => url && new URL(url).origin !== devOrigin,
    )
  ) {
    throw new Error("Auto sign-in requires a matching localhost auth URL.");
  }
  // Match plain Next dev, which uses the main seed even in a linked worktree.
  requireLocalDatabase(DATABASE_URL);
} else {
  requireLocalDatabase();
}

const origin =
  devOrigin ??
  process.env.AUTH_URL ??
  readAgentServer(process.cwd())?.url ??
  "http://localhost:3000";

// Imported only after the guard, since loading them connects `@/db`.
const { createSignInLinkForEmail } = await import("@/lib/auth/sign-in-link");
const { getAllPlayers } = await import("@/modules/players/server");

// A copy of prod (a Bug Report snapshot, `pnpm db:copy-prod`) has Platform
// Admins with real addresses the agent has no reason to know.
async function platformAdminEmail() {
  const admin = (await getAllPlayers()).find(
    (p) => p.isPlatformAdmin && p.email,
  );
  if (!admin?.email) throw new Error("No Platform Admin has an email.");
  return admin.email;
}

const email = who === "admin" ? await platformAdminEmail() : who;
const result = await createSignInLinkForEmail({ email, origin });
if (!result.ok) throw new Error(result.error);
console.log(result.url);
process.exit(0);
