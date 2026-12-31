"use server";

import { getPlayerToday } from "@/lib/dates/server";
import { handleFromName } from "@/lib/handle";
import * as availability from "@/modules/availability/server";
import * as clubs from "@/modules/clubs/server";
import { authedAction } from "@/modules/players/server";
import {
  AnswerForPlayerSchema,
  AvailabilityAnswerSchema,
  AvailabilityEmailOptOutSchema,
  ClubCreateSchema,
  ClubMembershipSchema,
  ClubWriteSchema,
} from "./schema";
import { refreshIfOk } from "../_lib/refresh";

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
