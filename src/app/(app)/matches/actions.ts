"use server";

import { z } from "zod";

import { authedAction } from "@/modules/players/server";
import * as matches from "@/modules/matches/server";
import { MatchCreateSchema, MatchUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";
import { roundScorecardUploadFor } from "../_lib/round-scorecard-upload";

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

export const uploadMatchRoundScorecard = roundScorecardUploadFor("match");
