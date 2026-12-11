import { redirect } from "next/navigation";
import { z } from "zod";

import { authedFormAction } from "@/modules/players/server";
import {
  roundScorecardImporter,
  type UploadRoundScorecardState,
} from "@/modules/rounds/server";

// Same message the importer gives a bad event id, so the bound id's refusal
// reads like every other refusal on the upload page.
const EventIdSchema = z
  .number("Event not found.")
  .int()
  .positive("Event not found.");

type EventKind = Parameters<
  typeof roundScorecardImporter.importRoundScorecard
>[0]["eventKind"];

/** The upload page's `useActionState` action for one kind of event. */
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
