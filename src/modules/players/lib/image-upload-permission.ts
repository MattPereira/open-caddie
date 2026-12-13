import { getPlayerById } from "./reads";

type ImageUploadPermission = "allowed" | "forbidden" | "invalid-path";

type UploadFolder = { ownerKey: string | null; matchesUsername: boolean };

function uploadFolderOf(pathname: string): UploadFolder | null {
  if (/^courses\/[^/]+\//.test(pathname)) {
    return { ownerKey: null, matchesUsername: false };
  }

  const playerImage = pathname.match(/^users\/([^/]+)\//);
  if (playerImage) {
    return { ownerKey: playerImage[1], matchesUsername: true };
  }

  const roundScorecard = pathname.match(
    /^round-scorecards\/(?:[^/]+\/)?([^/]+)\//,
  );
  if (roundScorecard) {
    return { ownerKey: roundScorecard[1], matchesUsername: false };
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

  const ownsFolder =
    folder.ownerKey === actorId ||
    (folder.matchesUsername && folder.ownerKey === storedActor?.username);
  return ownsFolder ? "allowed" : "forbidden";
}
