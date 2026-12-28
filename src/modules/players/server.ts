import "server-only";

export {
  authedAction,
  authedFormAction,
  type AuthedActionRefusal,
} from "./lib/authed-action";
export {
  getAllPlayers,
  getCurrentPlayer,
  getEditablePlayer,
  getPlayerById,
  getPlayerCount,
  getPlayerRoundsById,
  getPlayerStatsById,
  getSignedInPlayer,
  hasPlayerWithEmail,
  isViewingAsPlayer,
  type EditablePlayer,
} from "./lib/reads";
export { getImageUploadPermission } from "./lib/image-upload-permission";
export {
  /** @internal The seed stores its static images and tests old rows with it. */
  storePlayerPhotoUnchecked,
} from "./lib/player-photo";
export {
  hasPlatformAdminRole,
  platformAdminSql,
  requirePlatformAdmin,
} from "./lib/platform-admin";
export {
  completeOnboarding,
  /** @internal The seed and tests call it. */
  createFirstPlatformAdmin,
  createPlayer,
  deletePlayer,
  updatePlayer,
  type PlayerCreateInput,
  type PlayerCreateResult,
  type PlayerUpdateInput,
} from "./lib/writes";
