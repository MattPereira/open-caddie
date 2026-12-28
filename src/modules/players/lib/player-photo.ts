import { eq, like } from "drizzle-orm";

import { db } from "@/db";
import { players } from "@/db/schema";
import { safeDeleteBlob } from "@/lib/images/blob";
import { getImageUploadPermission } from "./image-upload-permission";

const PLAYER_PHOTO_URL =
  /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/(users\/[\w-]+\/[\w.-]+)$/;

function playerPhotoPathname(url: string | null): string | undefined {
  return url?.match(PLAYER_PHOTO_URL)?.[1];
}

export async function refusePhotoNotTheirs(
  actingPlayerId: string,
  image: string | null,
): Promise<{ ok: false; error: string } | null> {
  if (!image) return null;
  const pathname = playerPhotoPathname(image);
  const permission =
    pathname &&
    (await getImageUploadPermission(
      actingPlayerId,
      pathname,
      async () => "forbidden",
    ));
  return permission === "allowed"
    ? null
    : { ok: false, error: "That photo can't be used. Upload a new one." };
}

export async function deleteUnusedPlayerPhoto(
  url: string | null,
): Promise<void> {
  const pathname = playerPhotoPathname(url);
  if (!pathname) return;

  const [playerShowingIt] = await db
    .select({ id: players.id })
    .from(players)
    .where(like(players.image, `%/${pathname}%`))
    .limit(1);
  if (!playerShowingIt) await safeDeleteBlob(url);
}

/** @internal See `server.ts`. */
export async function storePlayerPhotoUnchecked(
  playerId: string,
  image: string,
): Promise<void> {
  await db.update(players).set({ image }).where(eq(players.id, playerId));
}
