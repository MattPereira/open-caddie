import { count, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { pairingMembers, pairings, rounds, tournaments } from "@/db/schema";
import { requirePlatformAdmin } from "@/modules/players/server";
import { PAIRING_MAX_MEMBERS } from "./pairings";

type PairingWriteResult =
  | { ok: true; id?: number }
  | { ok: false; error: string };

const NOT_ADMIN = "Only admins can manage Pairings.";

export async function createPairing(
  playerId: string,
  values: { tournamentId: number },
): Promise<PairingWriteResult> {
  const admin = await requirePlatformAdmin(playerId, NOT_ADMIN);
  if (!admin.ok) return admin;

  const { tournamentId } = values;
  // Stryker disable ObjectLiteral: existence check; an empty projection returns the same rows
  const [tournament] = await db
    .select({ id: tournaments.id })
    .from(tournaments)
    .where(eq(tournaments.id, tournamentId))
    .limit(1);
  // Stryker restore ObjectLiteral
  if (!tournament) {
    return { ok: false, error: "Tournament not found." };
  }

  const created = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from tournaments where id = ${tournamentId} for update`,
    );
    const [highest] = await tx
      .select({ sortOrder: pairings.sortOrder })
      .from(pairings)
      .where(eq(pairings.tournamentId, tournamentId))
      .orderBy(desc(pairings.sortOrder))
      .limit(1);
    const number = (highest?.sortOrder ?? 0) + 1;
    const [pairing] = await tx
      .insert(pairings)
      .values({ tournamentId, name: `Pairing ${number}`, sortOrder: number })
      .returning({ id: pairings.id });
    return pairing;
  });

  return { ok: true, id: created.id };
}

async function getPairingTournamentId(pairingId: number) {
  const [pairing] = await db
    .select({ tournamentId: pairings.tournamentId })
    .from(pairings)
    .where(eq(pairings.id, pairingId))
    .limit(1);
  return pairing?.tournamentId ?? null;
}

export async function renamePairing(
  playerId: string,
  values: { pairingId: number; name: string },
): Promise<PairingWriteResult> {
  const admin = await requirePlatformAdmin(playerId, NOT_ADMIN);
  if (!admin.ok) return admin;

  const { pairingId } = values;
  const name = values.name.trim();
  if (!name) return { ok: false, error: "Name is required" };
  if (name.length > 60) return { ok: false, error: "Name is too long" };
  const tournamentId = await getPairingTournamentId(pairingId);
  if (tournamentId == null) {
    return { ok: false, error: "Pairing not found." };
  }

  await db.update(pairings).set({ name }).where(eq(pairings.id, pairingId));
  return { ok: true, id: pairingId };
}

export async function deletePairing(
  playerId: string,
  values: { pairingId: number },
): Promise<PairingWriteResult> {
  const admin = await requirePlatformAdmin(playerId, NOT_ADMIN);
  if (!admin.ok) return admin;

  const { pairingId } = values;
  const tournamentId = await getPairingTournamentId(pairingId);
  if (tournamentId == null) {
    return { ok: false, error: "Pairing not found." };
  }

  await db.delete(pairings).where(eq(pairings.id, pairingId));
  return { ok: true, id: pairingId };
}

export async function assignRoundToPairing(
  playerId: string,
  values: { pairingId: number; roundId: number },
): Promise<PairingWriteResult> {
  const admin = await requirePlatformAdmin(playerId, NOT_ADMIN);
  if (!admin.ok) return admin;

  const { pairingId, roundId } = values;
  const assigned = await db.transaction(async (tx) => {
    const [pairing] = await tx
      .select({ tournamentId: pairings.tournamentId })
      .from(pairings)
      .where(eq(pairings.id, pairingId))
      .limit(1);
    if (!pairing) return { ok: false as const, error: "Pairing not found." };

    await tx.execute(
      sql`select id from tournaments where id = ${pairing.tournamentId} for update`,
    );

    const [round] = await tx
      .select({ tournamentId: rounds.tournamentId })
      .from(rounds)
      .where(eq(rounds.id, roundId))
      .limit(1);
    if (!round)
      return { ok: false as const, error: "Player's round not found." };
    if (round.tournamentId !== pairing.tournamentId) {
      return {
        ok: false as const,
        error: "That player is not in this Tournament.",
      };
    }

    const [existing] = await tx
      .select({ pairingId: pairingMembers.pairingId })
      .from(pairingMembers)
      .where(eq(pairingMembers.roundId, roundId))
      .limit(1);
    if (existing?.pairingId === pairingId) {
      return { ok: true as const, tournamentId: pairing.tournamentId };
    }

    const [members] = await tx
      .select({ value: count() })
      .from(pairingMembers)
      .where(eq(pairingMembers.pairingId, pairingId));
    // Stryker disable next-line OptionalChaining: count() always returns one row
    if ((members?.value ?? 0) >= PAIRING_MAX_MEMBERS) {
      return {
        ok: false as const,
        error: `A Pairing holds at most ${PAIRING_MAX_MEMBERS} players.`,
      };
    }

    await tx.delete(pairingMembers).where(eq(pairingMembers.roundId, roundId));
    await tx.insert(pairingMembers).values({
      tournamentId: pairing.tournamentId,
      pairingId,
      roundId,
    });
    return { ok: true as const, tournamentId: pairing.tournamentId };
  });

  if (!assigned.ok) return assigned;
  return { ok: true, id: roundId };
}

export async function removeRoundFromPairing(
  playerId: string,
  values: { roundId: number },
): Promise<PairingWriteResult> {
  const admin = await requirePlatformAdmin(playerId, NOT_ADMIN);
  if (!admin.ok) return admin;

  const { roundId } = values;
  // Stryker disable ObjectLiteral: existence check; an empty projection returns the same rows
  const [member] = await db
    .select({ tournamentId: pairingMembers.tournamentId })
    .from(pairingMembers)
    .where(eq(pairingMembers.roundId, roundId))
    .limit(1);
  // Stryker restore ObjectLiteral
  if (!member) {
    return { ok: false, error: "That player is not in a Pairing." };
  }

  await db.delete(pairingMembers).where(eq(pairingMembers.roundId, roundId));
  return { ok: true, id: roundId };
}
