"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { authedAction, getSignedInPlayer } from "@/modules/players/server";
import * as tournaments from "@/modules/tournaments/server";
import {
  roundScorecardImporter,
  type UploadRoundScorecardState,
} from "@/modules/rounds/server";
import { TournamentCreateSchema, TournamentUpdateSchema } from "./schema";
import { refreshIfOk } from "../_lib/refresh";

export type ActionResult =
  | { ok: true; id?: number }
  | { ok: false; error: string };

export const createTournament = authedAction(
  TournamentCreateSchema,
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
  async (actor, values) => {
    return refreshIfOk(await tournaments.updateTournament(actor.id, values));
  },
);

export const deleteTournament = authedAction(
  z.number().int().positive(),
  async (actor, id) =>
    refreshIfOk(await tournaments.deleteTournament(actor.id, id)),
);

const AddPlayersSchema = z.object({
  tournamentId: z.number().int().positive(),
  playerIds: z.array(z.string().min(1)).min(1),
});

export type AddPlayersValues = z.infer<typeof AddPlayersSchema>;

export const addPlayersToTournament = authedAction(
  AddPlayersSchema,
  async (actor, values) => {
    return refreshIfOk(
      await tournaments.addPlayersToTournament(actor.id, values),
    );
  },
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

export type PairingCreateValues = z.infer<typeof PairingCreateSchema>;
export type PairingRenameValues = z.infer<typeof PairingRenameSchema>;
export type PairingDeleteValues = z.infer<typeof PairingDeleteSchema>;
export type PairingAssignValues = z.infer<typeof PairingAssignSchema>;
export type PairingUnassignValues = z.infer<typeof PairingUnassignSchema>;

export const createPairing = authedAction(
  PairingCreateSchema,
  async (actor, values) => {
    return refreshIfOk(await tournaments.createPairing(actor.id, values));
  },
);

export const renamePairing = authedAction(
  PairingRenameSchema,
  async (actor, values) => {
    return refreshIfOk(await tournaments.renamePairing(actor.id, values));
  },
);

export const deletePairing = authedAction(
  PairingDeleteSchema,
  async (actor, values) => {
    return refreshIfOk(await tournaments.deletePairing(actor.id, values));
  },
);

export const assignRoundToPairing = authedAction(
  PairingAssignSchema,
  async (actor, values) => {
    return refreshIfOk(
      await tournaments.assignRoundToPairing(actor.id, values),
    );
  },
);

export const removeRoundFromPairing = authedAction(
  PairingUnassignSchema,
  async (actor, values) => {
    return refreshIfOk(
      await tournaments.removeRoundFromPairing(actor.id, values),
    );
  },
);

export async function uploadTournamentRoundScorecard(
  tournamentId: number,
  _state: UploadRoundScorecardState,
  formData: FormData,
): Promise<UploadRoundScorecardState> {
  const actor = await getSignedInPlayer();
  if (!actor) return { error: "You must be signed in." };

  const result = await roundScorecardImporter.importRoundScorecard({
    playerId: actor.id,
    eventKind: "tournament",
    eventId: tournamentId,
    formData,
  });
  if (!result.ok) return { error: result.error };
  redirect(result.redirectPath);
}
