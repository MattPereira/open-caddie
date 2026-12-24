"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { stopViewingAsPlayer } from "@/auth";
import { authedAction } from "@/modules/players/server";
import {
  fileBugReport,
  type BugReportSubmission,
} from "@/modules/bug-reports/server";

export const reportBug = authedAction(
  z.custom<BugReportSubmission>(),
  (actor, submission) => fileBugReport(actor.id, submission),
);

export const stopViewing = authedAction(
  z.string().min(1),
  async (_actor, viewedPlayerId): Promise<void> => {
    const { signedIn } = await stopViewingAsPlayer();
    redirect(
      signedIn ? `/players/${encodeURIComponent(viewedPlayerId)}` : "/login",
    );
  },
  { refuse: () => redirect("/login") },
);
