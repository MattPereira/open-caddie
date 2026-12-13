import { getPlayerById } from "./reads";

type ImageUploadPermission = "allowed" | "forbidden" | "invalid-path";

type UploadFolder =
  | { kind: "course" }
  | { kind: "player-image"; playerIdOrUsername: string }
  | { kind: "round-scorecard"; playerId: string };

function uploadFolderOf(pathname: string): UploadFolder | null {
  if (/^courses\/[^/]+\//.test(pathname)) return { kind: "course" };

  const playerImage = pathname.match(/^users\/([^/]+)\//);
  if (playerImage) {
    return { kind: "player-image", playerIdOrUsername: playerImage[1] };
  }

  const roundScorecard = pathname.match(
    /^round-scorecards\/(?:[^/]+\/)?([^/]+)\//,
  );
  if (roundScorecard) {
    return { kind: "round-scorecard", playerId: roundScorecard[1] };
  }

  return null;
}

function ownsFolder(
  folder: UploadFolder,
  actorId: string,
  storedUsername: string | null | undefined,
): boolean {
  switch (folder.kind) {
    case "course":
      return false;
    case "player-image":
      return (
        folder.playerIdOrUsername === actorId ||
        folder.playerIdOrUsername === storedUsername
      );
    case "round-scorecard":
      return folder.playerId === actorId;
  }
}

export async function getImageUploadPermission(
  actorId: string,
  pathname: string,
): Promise<ImageUploadPermission> {
  const folder = uploadFolderOf(pathname);
  if (!folder) return "invalid-path";

  const storedActor = await getPlayerById(actorId);
  if (storedActor?.isPlatformAdmin) return "allowed";

  return ownsFolder(folder, actorId, storedActor?.username)
    ? "allowed"
    : "forbidden";
}
