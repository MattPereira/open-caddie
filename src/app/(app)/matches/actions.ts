"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { authedAction, authedFormAction } from "@/modules/players/server";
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

export const uploadMatchRoundScorecard = authedFormAction(
  z.number().int().positive(),
  async (actor, matchId, formData): Promise<UploadRoundScorecardState> => {
    const result = await roundScorecardImporter.importRoundScorecard({
      playerId: actor.id,
      eventKind: "match",
      eventId: matchId,
      formData,
    });
    if (!result.ok) return { error: result.error };
    redirect(result.redirectPath);
  },
  { refuse: ({ error }): UploadRoundScorecardState => ({ error }) },
);
