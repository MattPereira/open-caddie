"use server";

import * as clubs from "@/modules/clubs/server";
import { authedAction } from "@/modules/players/server";
import {
  ClubCreateSchema,
  ClubMembershipSchema,
  ClubWriteSchema,
} from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createClub = authedAction(
  ClubCreateSchema,
  async (actor, values) =>
    refreshIfOk(await clubs.createClub(actor.id, values)),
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
