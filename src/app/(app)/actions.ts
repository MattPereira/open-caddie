"use server";

import { z } from "zod";
import { authedAction } from "@/modules/players/server";
import {
  fileBugReport,
  type BugReportSubmission,
} from "@/modules/bug-reports/server";

export const reportBug = authedAction(
  z.custom<BugReportSubmission>(),
  (actor, submission) => fileBugReport(actor.id, submission),
);
