import { eq } from "drizzle-orm";

import { db } from "@/db";
import { clubs, players } from "@/db/schema";
import { AVAILABILITY_LINK_SECONDS } from "@/lib/auth/lifetimes";
import { mintSignInToken } from "@/lib/auth/sign-in-link";
import { required } from "@/lib/required";
import { pathWithSearchParams } from "@/lib/search-params";
import { displayName } from "@/modules/players";
import { requirePlatformAdmin } from "@/modules/players/server";
import { getEmailRecipients } from "./asked-players";
import { deliver } from "./delivery";
import { needsFirstEmail } from "./email-plan";
import { availabilityEmail } from "./email-text";
import { getAvailabilityRequest, type AskedPlayer } from "./reads";
import { availabilityPath, findRequest } from "./requests";
import { recordAvailabilityEmails } from "./writes";

export type SendResult =
  | { ok: true; emailedCount: number }
  | { ok: false; error: string };

type Sending = { today: Date; origin: string };
type Sender = { id: string; name: string; email: string };

export async function emailPlayersNotYetEmailed(
  actingPlayerId: string,
  requestId: number,
  sending: Sending,
): Promise<SendResult> {
  const sender = await findSender(
    actingPlayerId,
    "Only Platform Admins can email Players about Availability.",
  );
  if (!sender.ok) return sender;
  return emailAskedPlayers(sender, requestId, sending, needsFirstEmail);
}

export async function remindUnansweredPlayers(
  actingPlayerId: string,
  requestId: number,
  sending: Sending,
): Promise<SendResult> {
  const sender = await findSender(
    actingPlayerId,
    "Only Platform Admins can remind Players about Availability.",
  );
  if (!sender.ok) return sender;
  return emailAskedPlayers(
    sender,
    requestId,
    sending,
    (player) => !player.hasAnswered,
  );
}

async function findSender(
  playerId: string,
  notAdminError: string,
): Promise<({ ok: true } & Sender) | { ok: false; error: string }> {
  const admin = await requirePlatformAdmin(playerId, notAdminError);
  if (!admin.ok) return admin;
  const [player] = await db
    .select({
      email: players.email,
      firstName: players.firstName,
      lastName: players.lastName,
      username: players.username,
    })
    .from(players)
    .where(eq(players.id, playerId));
  const email = player?.email?.trim();
  if (!email)
    return {
      ok: false,
      error: "You need an email address first, so Players can reply to you.",
    };
  return { ok: true, id: playerId, name: displayName(player), email };
}

async function emailAskedPlayers(
  sender: Sender,
  requestId: number,
  { today, origin }: Sending,
  isIncluded: (player: AskedPlayer) => boolean,
): Promise<SendResult> {
  const found = await findRequest(requestId);
  if (!found) return { ok: false, error: "Availability Request not found." };

  const [[storedClub], view, emailable] = await Promise.all([
    db
      .select({ name: clubs.name, handle: clubs.handle })
      .from(clubs)
      .where(eq(clubs.id, found.clubId)),
    getAvailabilityRequest(requestId, {
      clubId: found.clubId,
      viewerId: sender.id,
      today,
    }),
    getEmailRecipients(found.clubId),
  ]);
  const club = required(storedClub, "the request's Club");
  const { days, askedPlayers } = required(view, "the Availability Request");
  if (days.length === 0)
    return { ok: false, error: "This request's days have passed." };

  const path = availabilityPath({ id: requestId, clubHandle: club.handle });
  const statuses = new Map(
    required(askedPlayers, "the asked Players").map((player) => [
      player.playerId,
      player,
    ]),
  );
  const recipients = emailable.flatMap((recipient) => {
    const status = statuses.get(recipient.playerId);
    return status && isIncluded(status)
      ? [{ ...recipient, isReminder: status.isEmailed }]
      : [];
  });

  const emails = await Promise.all(
    recipients.map(async (recipient) => ({
      playerId: recipient.playerId,
      email: {
        to: recipient.to,
        ...availabilityEmail({
          clubName: club.name,
          firstName: recipient.firstName,
          days: days.map(({ day }) => day),
          url: recipient.platformAdmin
            ? `${origin}${path}`
            : await signInUrl(origin, requestId, recipient.to),
          sender,
          isReminder: recipient.isReminder,
        }),
      },
    })),
  );
  const { accepted, refusal } = await deliver(emails);
  if (accepted.length > 0) await recordAvailabilityEmails(requestId, accepted);

  if (refusal) {
    const refusedCount = emails.length - accepted.length;
    return {
      ok: false,
      error: `${refusedCount} of ${emails.length} emails weren't confirmed as sent. ${refusal}`,
    };
  }
  return { ok: true, emailedCount: accepted.length };
}

async function signInUrl(origin: string, requestId: number, email: string) {
  const token = await mintSignInToken(email, AVAILABILITY_LINK_SECONDS);
  const path = pathWithSearchParams(
    "/availability/continue",
    { request: String(requestId) },
    new URLSearchParams({ token }),
  );
  return `${origin}${path}`;
}
