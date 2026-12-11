import "server-only";

export { getAllMatches, getMatchById } from "./lib/reads";
export {
  createMatch,
  deleteMatch,
  updateMatch,
  type MatchCreateInput,
} from "./lib/writes";
