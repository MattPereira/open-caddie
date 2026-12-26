"use server";

import { z } from "zod";
import { getPlayerToday } from "@/lib/dates/server";
import { authedAction } from "@/modules/players/server";
import * as rounds from "@/modules/rounds/server";
import {
  CasualRoundSchema,
  RoundGreenieDeleteSchema,
  RoundGreenieSchema,
  RoundScorecardChangesSchema,
  RoundScoreSchema,
  RoundSettingsSchema,
} from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createCasualRound = authedAction(
  CasualRoundSchema,
  async (actor, values) =>
    refreshIfOk(
      await rounds.createRound(
        actor.id,
        { ...values, tournamentId: null },
        await getPlayerToday(),
      ),
    ),
);

export const deleteRound = authedAction(
  z.number().int().positive(),
  async (actor, roundId) =>
    refreshIfOk(await rounds.deleteRound(actor.id, roundId)),
);

export const changeRoundSettings = authedAction(
  RoundSettingsSchema,
  async (actor, { roundId, teeId, playerIndexOverride }) =>
    refreshIfOk(
      await rounds.changeRoundSettings(actor.id, roundId, {
        teeId,
        playerIndexOverride:
          playerIndexOverride === "" ? null : playerIndexOverride,
      }),
    ),
);

export const recordRoundScorecardChanges = authedAction(
  RoundScorecardChangesSchema,
  async (actor, { roundId, scores, greenies }) =>
    refreshIfOk(
      await rounds.recordScorecardChanges(actor.id, {
        scores: scores.map((score) => ({ roundId, ...score })),
        greenies: greenies.map((greenie) => ({ roundId, ...greenie })),
      }),
    ),
);

export const upsertRoundScore = authedAction(
  RoundScoreSchema,
  async (actor, score) =>
    refreshIfOk(
      await rounds.recordScorecardChanges(actor.id, { scores: [score] }),
    ),
);

export const upsertRoundGreenie = authedAction(
  RoundGreenieSchema,
  async (actor, { roundId, hole, feet, inches }) =>
    refreshIfOk(
      await rounds.recordScorecardChanges(actor.id, {
        greenies: [{ roundId, hole, distance: { feet, inches } }],
      }),
    ),
);

export const deleteRoundGreenie = authedAction(
  RoundGreenieDeleteSchema,
  async (actor, { roundId, hole }) =>
    refreshIfOk(
      await rounds.recordScorecardChanges(actor.id, {
        greenies: [{ roundId, hole, distance: null }],
      }),
    ),
);
