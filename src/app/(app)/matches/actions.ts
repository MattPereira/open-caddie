"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { authedAction, getSignedInPlayer } from "@/modules/players/server";
import * as matches from "@/modules/matches/server";
import {
  roundScorecardImporter,
  type UploadRoundScorecardState,
} from "@/modules/rounds/server";
import { MatchCreateSchema, MatchUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createMatch = authedAction(
  MatchCreateSchema,
  async (actor, values) =>
    refreshIfOk(await matches.createMatch(actor.id, values)),
);

export const updateMatch = authedAction(
  MatchUpdateSchema,
  async (actor, values) =>
    refreshIfOk(await matches.updateMatch(actor.id, values)),
);

export const deleteMatch = authedAction(
  z.number().int().positive(),
  async (actor, id) => refreshIfOk(await matches.deleteMatch(actor.id, id)),
);

export async function uploadMatchRoundScorecard(
  matchId: number,
  _state: UploadRoundScorecardState,
  formData: FormData,
): Promise<UploadRoundScorecardState> {
  const actor = await getSignedInPlayer();
  if (!actor) return { error: "You must be signed in." };

  const result = await roundScorecardImporter.importRoundScorecard({
    playerId: actor.id,
    eventKind: "match",
    eventId: matchId,
    formData,
  });
  if (!result.ok) return { error: result.error };
  redirect(result.redirectPath);
}
