import { getPlayerById } from "./reads";

type ImageUploadPermission = "allowed" | "forbidden" | "invalid-path";

type Uploader = { id: string; storedUsername: string | null | undefined };

type UploadFolder = { isOwnedBy: (uploader: Uploader) => boolean };

function uploadFolderOf(pathname: string): UploadFolder | null {
  if (/^courses\/[^/]+\//.test(pathname)) return { isOwnedBy: () => false };

  const playerImage = pathname.match(/^users\/([^/]+)\//);
  if (playerImage) {
    const [, playerIdOrUsername] = playerImage;
    return {
      isOwnedBy: ({ id, storedUsername }) =>
        playerIdOrUsername === id || playerIdOrUsername === storedUsername,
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

export async function getImageUploadPermission(
  actorId: string,
  pathname: string,
): Promise<ImageUploadPermission> {
  const folder = uploadFolderOf(pathname);
  if (!folder) return "invalid-path";

  const storedActor = await getPlayerById(actorId);
  if (storedActor?.isPlatformAdmin) return "allowed";

  return folder.isOwnedBy({
    id: actorId,
    storedUsername: storedActor?.username,
  })
    ? "allowed"
    : "forbidden";
}
