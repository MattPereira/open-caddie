"use server";

import { z } from "zod";

import { getPlayerToday } from "@/lib/dates/server";
import { authedAction } from "@/modules/players/server";
import * as rounds from "@/modules/rounds/server";
import * as tournaments from "@/modules/tournaments/server";
import { TournamentFormSchema, TournamentUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";
import { roundScorecardUploadFor } from "../_lib/round-scorecard-upload";

export type ActionResult =
  | { ok: true; id?: number }
  | { ok: false; error: string };

export const createTournament = authedAction(
  TournamentFormSchema,
  async (actor, values) => {
    const { seasonId, ...rest } = values;
    return refreshIfOk(
      await tournaments.createTournament(actor.id, {
        ...rest,
        seasonId: seasonId === "" ? null : seasonId,
      }),
    );
  },
);

export const updateTournament = authedAction(
  TournamentUpdateSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.updateTournament(actor.id, values)),
);

export const deleteTournament = authedAction(
  z.number().int().positive(),
  async (actor, id) =>
    refreshIfOk(await tournaments.deleteTournament(actor.id, id)),
);

export const joinTournament = authedAction(
  z.number().int().positive(),
  async (actor, id) =>
    refreshIfOk(
      await rounds.joinTournament(actor.id, id, await getPlayerToday()),
    ),
);

const AddPlayersSchema = z.object({
  tournamentId: z.number().int().positive(),
  playerIds: z.array(z.string().min(1)).min(1),
});

export const addPlayersToTournament = authedAction(
  AddPlayersSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.addPlayersToTournament(actor.id, values)),
);

const PairingCreateSchema = z.object({
  tournamentId: z.number().int().positive(),
});

const PairingRenameSchema = z.object({
  pairingId: z.number().int().positive(),
  name: z.string(),
});

const PairingDeleteSchema = z.object({
  pairingId: z.number().int().positive(),
});

const PairingAssignSchema = z.object({
  pairingId: z.number().int().positive(),
  roundId: z.number().int().positive(),
});

const PairingUnassignSchema = z.object({
  roundId: z.number().int().positive(),
});

export const createPairing = authedAction(
  PairingCreateSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.createPairing(actor.id, values)),
);

export const renamePairing = authedAction(
  PairingRenameSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.renamePairing(actor.id, values)),
);

export const deletePairing = authedAction(
  PairingDeleteSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.deletePairing(actor.id, values)),
);

export const assignRoundToPairing = authedAction(
  PairingAssignSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.assignRoundToPairing(actor.id, values)),
);

export const removeRoundFromPairing = authedAction(
  PairingUnassignSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.removeRoundFromPairing(actor.id, values)),
);

const PlaysTournamentSkinsSchema = z.object({
  roundId: z.number().int().positive(),
  playsTournamentSkins: z.boolean(),
});

export const choosePlaysTournamentSkins = authedAction(
  PlaysTournamentSkinsSchema,
  async (actor, values) =>
    refreshIfOk(await tournaments.choosePlaysTournamentSkins(actor.id, values)),
);

export const uploadTournamentRoundScorecard =
  roundScorecardUploadFor("tournament");
