"use server";

import { z } from "zod";
import { authedAction } from "@/modules/players/server";
import {
  changeRoundSettings as changeRoundSettingsWrite,
  createRound as createRoundWrite,
  deleteRound as deleteRoundWrite,
  recordScorecardChanges,
} from "@/modules/rounds/server";
import {
  RoundConfigSchema,
  RoundGreenieDeleteSchema,
  RoundGreenieSchema,
  RoundScorecardChangesSchema,
  RoundScoreSchema,
  RoundSettingsSchema,
} from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export const createRound = authedAction(
  RoundConfigSchema,
  async (actor, values) =>
    refreshIfOk(await createRoundWrite(actor.id, values)),
);

export const deleteRound = authedAction(
  z.number().int().positive(),
  async (actor, roundId) =>
    refreshIfOk(await deleteRoundWrite(actor.id, roundId)),
);

export const changeRoundSettings = authedAction(
  RoundSettingsSchema,
  async (actor, { roundId, teeId, playerIndexOverride }) =>
    refreshIfOk(
      await changeRoundSettingsWrite(actor.id, roundId, {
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
      await recordScorecardChanges(actor.id, {
        scores: scores.map((score) => ({ roundId, ...score })),
        greenies: greenies.map((greenie) => ({ roundId, ...greenie })),
      }),
    ),
);

export const upsertRoundScore = authedAction(
  RoundScoreSchema,
  async (actor, score) =>
    refreshIfOk(await recordScorecardChanges(actor.id, { scores: [score] })),
);

export const upsertRoundGreenie = authedAction(
  RoundGreenieSchema,
  async (actor, { roundId, hole, feet, inches }) =>
    refreshIfOk(
      await recordScorecardChanges(actor.id, {
        greenies: [{ roundId, hole, distance: { feet, inches } }],
      }),
    ),
);

export const deleteRoundGreenie = authedAction(
  RoundGreenieDeleteSchema,
  async (actor, { roundId, hole }) =>
    refreshIfOk(
      await recordScorecardChanges(actor.id, {
        greenies: [{ roundId, hole, distance: null }],
      }),
    ),
);
