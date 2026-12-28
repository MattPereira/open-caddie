import { eq, or } from "drizzle-orm";

import { db } from "@/db";
import { players } from "@/db/schema";
import { getPlayerById } from "./reads";
import { isDraftUploadFolderName } from "./username";

type ImageUploadPermission = "allowed" | "forbidden" | "invalid-path";

type CourseFolderAccess = (
  actorId: string,
  handle: string,
) => Promise<"allowed" | "locked" | "forbidden" | "no_course">;

type Uploader = { id: string; storedUsername: string | null | undefined };

type UploadFolder = {
  isOwnedBy: (uploader: Uploader) => boolean;
  draftName?: string;
  courseHandle?: string;
};

function uploadFolderOf(pathname: string): UploadFolder | null {
  const courseImage = pathname.match(/^courses\/([^/]+)\//);
  if (courseImage) {
    return { isOwnedBy: () => false, courseHandle: courseImage[1] };
  }

  const playerImage = pathname.match(/^users\/([^/]+)\//);
  if (playerImage) {
    const [, playerIdOrUsername] = playerImage;
    return {
      isOwnedBy: ({ id, storedUsername }) =>
        playerIdOrUsername === id || playerIdOrUsername === storedUsername,
      draftName: isDraftUploadFolderName(playerIdOrUsername)
        ? playerIdOrUsername
        : undefined,
    };
  }

  const roundScorecard = pathname.match(
    /^round-scorecards\/(?:[^/]+\/)?([^/]+)\//,
  );
  if (roundScorecard) {
    const [, playerId] = roundScorecard;
    return { isOwnedBy: ({ id }) => playerId === id };
  }

  return null;
}

async function belongsToAPlayer(folderName: string): Promise<boolean> {
  const [owner] = await db
    .select({ id: players.id })
    .from(players)
    .where(or(eq(players.id, folderName), eq(players.username, folderName)))
    .limit(1);
  return owner !== undefined;
}

async function mayUploadToCourseFolder(
  actorId: string,
  folderName: string,
  getCourseEditAccess: CourseFolderAccess,
): Promise<boolean> {
  const access = await getCourseEditAccess(actorId, folderName);
  return (
    access === "allowed" ||
    (access === "no_course" && isDraftUploadFolderName(folderName))
  );
}

export async function getImageUploadPermission(
  actorId: string,
  pathname: string,
  getCourseEditAccess: CourseFolderAccess,
): Promise<ImageUploadPermission> {
  const folder = uploadFolderOf(pathname);
  if (!folder) return "invalid-path";

  const storedActor = await getPlayerById(actorId);
  if (storedActor?.platformAdmin) return "allowed";

  if (folder.courseHandle) {
    return storedActor &&
      (await mayUploadToCourseFolder(
        actorId,
        folder.courseHandle,
        getCourseEditAccess,
      ))
      ? "allowed"
      : "forbidden";
  }

  if (folder.isOwnedBy({ id: actorId, storedUsername: storedActor?.username }))
    return "allowed";

  return storedActor &&
    folder.draftName &&
    !(await belongsToAPlayer(folder.draftName))
    ? "allowed"
    : "forbidden";
}
