"use server";

import * as clubs from "@/modules/clubs/server";
import { authedAction } from "@/modules/players/server";
import { ClubFormSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createClub = authedAction(ClubFormSchema, async (actor, values) =>
  refreshIfOk(await clubs.createClub(actor.id, values)),
);

export const updateClub = authedAction(ClubFormSchema, async (actor, values) =>
  refreshIfOk(await clubs.updateClub(actor.id, values)),
);
