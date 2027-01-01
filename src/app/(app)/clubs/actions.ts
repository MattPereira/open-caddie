"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { getPlayerToday } from "@/lib/dates/server";
import { handleFromName } from "@/lib/handle";
import * as availability from "@/modules/availability/server";
import * as clubs from "@/modules/clubs/server";
import { authedAction } from "@/modules/players/server";
import {
  AnswerForPlayerSchema,
  AvailabilityAnswerSchema,
  AvailabilityEmailOptOutSchema,
  AvailabilityRequestSchema,
  ClubCreateSchema,
  ClubMembershipSchema,
  ClubWriteSchema,
} from "./schema";
import { refreshIfOk } from "../_lib/refresh";
import { getRequestOrigin } from "../_lib/request-origin";

export const createClub = authedAction(
  ClubCreateSchema,
  async (actor, values) =>
    refreshIfOk(
      await clubs.createClub(actor.id, {
        ...values,
        handle: handleFromName(values.name),
      }),
    ),
);

export const updateClub = authedAction(ClubWriteSchema, async (actor, values) =>
  refreshIfOk(await clubs.updateClub(actor.id, values)),
);

export const addClubMember = authedAction(
  ClubMembershipSchema,
  async (actor, values) =>
    refreshIfOk(await clubs.addClubMember(actor.id, values)),
);

export const removeClubMember = authedAction(
  ClubMembershipSchema,
  async (actor, values) =>
    refreshIfOk(await clubs.removeClubMember(actor.id, values)),
);

export const answerAvailabilityRequest = authedAction(
  AvailabilityAnswerSchema,
  async (actor, values) =>
    refreshIfOk(
      await availability.answerAvailabilityRequest(
        actor.id,
        values,
        await getPlayerToday(),
      ),
    ),
);

export const answerForPlayer = authedAction(
  AnswerForPlayerSchema,
  async (actor, values) =>
    refreshIfOk(
      await availability.answerForPlayer(
        actor.id,
        values,
        await getPlayerToday(),
      ),
    ),
);

export const setAvailabilityEmailOptOut = authedAction(
  AvailabilityEmailOptOutSchema,
  async (actor, values) =>
    refreshIfOk(
      await availability.setAvailabilityEmailOptOut(actor.id, values),
    ),
);

export const sendAvailabilityRequest = authedAction(
  AvailabilityRequestSchema,
  async (actor, values) => {
    const origin = await getRequestOrigin();
    if (!origin.ok) return origin;
    return openIfSent(
      await availability.sendAvailabilityRequest(actor.id, values, {
        today: await getPlayerToday(),
        origin: origin.origin,
      }),
    );
  },
);

export const emailPlayersNotYetEmailed = authedAction(
  AvailabilityAnswerSchema.shape.requestId,
  async (actor, requestId) => {
    const origin = await getRequestOrigin();
    if (!origin.ok) return origin;
    return openIfSent(
      await availability.emailPlayersNotYetEmailed(actor.id, requestId, {
        today: await getPlayerToday(),
        origin: origin.origin,
      }),
    );
  },
);

export const remindUnansweredPlayers = authedAction(
  AvailabilityAnswerSchema.shape.requestId,
  async (actor, requestId) => {
    const origin = await getRequestOrigin();
    if (!origin.ok) return origin;
    const result = await availability.remindUnansweredPlayers(
      actor.id,
      requestId,
      { today: await getPlayerToday(), origin: origin.origin },
    );
    refresh();
    return result;
  },
);

function openIfSent(result: availability.SendResult) {
  if (result.ok) redirect(result.path);
  return result;
}
