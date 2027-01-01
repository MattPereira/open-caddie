import "server-only";

export { continueFromEmailLink, getEmailLinkVisit } from "./lib/email-link";
export {
  getAvailabilityRequest,
  getAvailabilitySendPlan,
  getCurrentAvailabilityRequestId,
  getPlayerAvailabilityRequests,
  type AskedPlayer,
  type AvailabilityRequestView,
  type PlayerAvailabilityRequest,
} from "./lib/reads";
export {
  emailPlayersNotYetEmailed,
  remindUnansweredPlayers,
  sendAvailabilityRequest,
  type SendResult,
} from "./lib/sending-writes";
export {
  answerAvailabilityRequest,
  answerForPlayer,
  /** @internal The seed and tests create Availability Requests through it. */
  createAvailabilityRequest,
  /** @internal The seed and tests record sent emails through it. */
  recordAvailabilityEmails,
  setAvailabilityEmailOptOut,
} from "./lib/writes";
