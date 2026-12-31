import { notFound } from "next/navigation";

import { getPlayerToday } from "@/lib/dates/server";
import { getAvailabilityRequest } from "@/modules/availability/server";
import { getClubByHandle } from "@/modules/clubs/server";
import { getCurrentPlayer } from "@/modules/players/server";

export const ASKED_PLAYERS_ID = "asked-players";

export async function loadRequest(params: {
  handle: string;
  requestId: string;
}) {
  const requestId = Number(params.requestId);
  if (!Number.isInteger(requestId) || requestId <= 0) notFound();

  const [club, player, today] = await Promise.all([
    getClubByHandle(decodeURIComponent(params.handle)),
    getCurrentPlayer(),
    getPlayerToday(),
  ]);
  if (!club) notFound();

  const request = await getAvailabilityRequest(requestId, {
    clubId: club.id,
    viewerId: player?.id ?? null,
    today,
  });
  if (!request) notFound();

  return {
    club,
    request,
    requestPath: `/clubs/${club.handle}/availability/${request.id}`,
  };
}
