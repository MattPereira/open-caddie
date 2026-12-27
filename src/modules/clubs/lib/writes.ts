import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { clubMembers, clubs } from "@/db/schema";
import { pgCode } from "@/lib/pg-errors";
import { requirePlatformAdmin } from "@/modules/players/server";
import { NO_POINTS, type PointRules } from "./point-rules";

type ClubMembership = { clubId: number; playerId: string };

export type ClubWriteResult = { ok: true } | { ok: false; error: string };

export type ClubCreateResult =
  | { ok: true; id: number }
  | { ok: false; error: string };

export type ClubWriteInput = {
  handle: string;
  name: string;
  logo: string;
  pointRules: PointRules;
  countedRoundLimit?: number | null;
};

export type ClubCreateInput = Omit<ClubWriteInput, "pointRules"> & {
  pointRules?: PointRules;
};

export async function createClub(
  actingPlayerId: string,
  values: ClubCreateInput,
): Promise<ClubCreateResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can add Clubs.",
  );
  if (!admin.ok) return admin;

  let id: number;
  try {
    [{ id }] = await db
      .insert(clubs)
      .values(normalize({ pointRules: NO_POINTS, ...values }))
      .returning({ id: clubs.id });
  } catch (e) {
    if (pgCode(e) === "23505") {
      return {
        ok: false,
        error: "A Club with that name already exists. Try a different name.",
      };
    }
    throw e;
  }

  return { ok: true, id };
}

export async function updateClub(
  actingPlayerId: string,
  values: ClubWriteInput,
): Promise<ClubWriteResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can edit Clubs.",
  );
  if (!admin.ok) return admin;

  const { handle, name, logo, pointRules, countedRoundLimit } =
    normalize(values);
  const updated = await db
    .update(clubs)
    .set({ name, logo, pointRules, countedRoundLimit })
    .where(eq(clubs.handle, handle))
    .returning({ id: clubs.id });
  if (updated.length === 0) return { ok: false, error: "Club not found." };

  return { ok: true };
}

export async function addClubMember(
  actingPlayerId: string,
  values: ClubMembership,
): Promise<ClubWriteResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can add Club Members.",
  );
  if (!admin.ok) return admin;

  try {
    await db.insert(clubMembers).values(values).onConflictDoNothing();
  } catch (e) {
    if (pgCode(e) === "23503") {
      return { ok: false, error: "Club or Player not found." };
    }
    throw e;
  }

  return { ok: true };
}

export async function removeClubMember(
  actingPlayerId: string,
  { clubId, playerId }: ClubMembership,
): Promise<ClubWriteResult> {
  const admin = await requirePlatformAdmin(
    actingPlayerId,
    "Only Platform Admins can remove Club Members.",
  );
  if (!admin.ok) return admin;

  await db
    .delete(clubMembers)
    .where(
      and(eq(clubMembers.clubId, clubId), eq(clubMembers.playerId, playerId)),
    );

  return { ok: true };
}

function normalize(values: ClubWriteInput) {
  return { ...values, logo: values.logo.length > 0 ? values.logo : null };
}
