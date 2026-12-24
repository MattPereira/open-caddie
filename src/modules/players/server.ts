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
  type EditablePlayer,
} from "./lib/reads";
export { getImageUploadPermission } from "./lib/image-upload-permission";
export {
  hasPlatformAdminRole,
  platformAdminColumn,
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
