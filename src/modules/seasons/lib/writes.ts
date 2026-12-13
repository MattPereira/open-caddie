import { and, desc, eq, sql } from "drizzle-orm";

import type { Transaction } from "@/db";
import { seasons } from "@/db/schema";

export type Season = typeof seasons.$inferSelect;

export async function startNextSeason(
  tx: Transaction,
  clubId: number,
): Promise<Season> {
  await lockClubSeasons(tx, clubId);
  const current = await getCurrentSeason(tx, clubId);
  return insertSeason(tx, clubId, (current?.number ?? 0) + 1);
}

export async function getOrCreateCurrentSeason(
  tx: Transaction,
  clubId: number,
): Promise<Season> {
  await lockClubSeasons(tx, clubId);
  return (await getCurrentSeason(tx, clubId)) ?? insertSeason(tx, clubId, 1);
}

export async function requireClubSeason(
  tx: Transaction,
  seasonId: number,
  clubId: number,
): Promise<Season> {
  const [season] = await tx
    .select()
    .from(seasons)
    .where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId)))
    .limit(1);
  if (!season) throw new Error("Selected Season does not belong to this Club.");
  return season;
}

async function lockClubSeasons(tx: Transaction, clubId: number) {
  await tx.execute(sql`select id from clubs where id = ${clubId} for update`);
}

async function getCurrentSeason(tx: Transaction, clubId: number) {
  const [season] = await tx
    .select()
    .from(seasons)
    .where(eq(seasons.clubId, clubId))
    .orderBy(desc(seasons.number))
    .limit(1);
  return season ?? null;
}

async function insertSeason(tx: Transaction, clubId: number, number: number) {
  const [season] = await tx
    .insert(seasons)
    .values({ clubId, number })
    .returning();
  return season;
}
