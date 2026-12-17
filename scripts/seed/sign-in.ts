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
  requireLocalDatabase(DATABASE_URL);
} else {
  requireLocalDatabase();
}

const origin =
  devOrigin ??
  process.env.AUTH_URL ??
  readAgentServer(process.cwd())?.url ??
  "http://localhost:3000";

const { createSignInLink, createSignInLinkForEmail } =
  await import("@/lib/auth/sign-in-link");
const { getAllPlayers } = await import("@/modules/players/server");

async function createPlatformAdminSignInLink() {
  for (const player of await getAllPlayers()) {
    if (!player.isPlatformAdmin) continue;
    const link = await createSignInLink({ playerId: player.id, origin });
    if (link.ok) return link;
  }
  throw new Error("No Platform Admin has an email.");
}

const result =
  who === "admin"
    ? await createPlatformAdminSignInLink()
    : await createSignInLinkForEmail({ email: who, origin });
if (!result.ok) throw new Error(result.error);
console.log(result.url);
process.exit(0);
