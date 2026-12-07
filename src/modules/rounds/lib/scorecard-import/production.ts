import { parseRoundScorecardImage } from "./parser";
import { createRoundScorecardImport } from "./workflow";

export const roundScorecardImporter = createRoundScorecardImport({
  parseImage: parseRoundScorecardImage,
});
