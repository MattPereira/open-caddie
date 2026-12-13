import { redirect } from "next/navigation";
import { z } from "zod";

import { authedFormAction } from "@/modules/players/server";
import {
  roundScorecardImporter,
  type UploadRoundScorecardState,
} from "@/modules/rounds/server";

const EventIdSchema = z
  .number("Event not found.")
  .int()
  .positive("Event not found.");

type EventKind = Parameters<
  typeof roundScorecardImporter.importRoundScorecard
>[0]["eventKind"];

export function roundScorecardUploadFor(eventKind: EventKind) {
  return authedFormAction(
    EventIdSchema,
    async (actor, eventId, formData): Promise<UploadRoundScorecardState> => {
      const result = await roundScorecardImporter.importRoundScorecard({
        playerId: actor.id,
        eventKind,
        eventId,
        formData,
      });
      if (!result.ok) return { error: result.error };
      redirect(result.redirectPath);
    },
    { refuse: ({ error }): UploadRoundScorecardState => ({ error }) },
  );
}
