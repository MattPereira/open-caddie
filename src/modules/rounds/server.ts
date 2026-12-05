import "server-only";

export {
  getActiveRoundForPlayer,
  getClosestGreenies,
  getLowestRounds,
} from "./lib/reads";
export {
  getMatchRounds,
  getRoundById,
  getSeasonRounds,
  getTournamentRounds,
  type CourseHole,
  type CourseTee,
  type DisplayRound,
  type MatchRound,
  type NetScoringRound,
  type RoundEvent,
  type RoundHoleGreenie,
  type RoundHoleScore,
  type StrokeIndexHole,
  type TournamentRound,
} from "./lib/display-round-reads";
export {
  getEventRoundAccess,
  getRoundAccess,
  type AccessedRound,
} from "./lib/access";
export {
  changeRoundSettings,
  recordScorecardChanges,
} from "./lib/scorecard-writes";
export {
  createRound,
  deleteRound,
  editEvent,
  type EditEventResult,
} from "./lib/writes";
// Tournament and Match writes call these inside their own transaction.
export { deleteEventRounds, insertEventRounds } from "./lib/writes";
export type { EventRef, EventSchedule } from "./lib/events";
export { roundScorecardImports } from "./lib/scorecard-import/production";
export {
  createRoundScorecardImport,
  getScorecardImportPlayers,
  type ImportRoundScorecardResult,
  type RoundScorecardImportDependencies,
  type ScorecardImportPlayer,
  type UploadRoundScorecardState,
} from "./lib/scorecard-import/workflow";
