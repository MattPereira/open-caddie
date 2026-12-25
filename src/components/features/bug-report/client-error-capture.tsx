"use client";

import { startCapturingClientErrors } from "@/modules/bug-reports/client";

startCapturingClientErrors();

export function ClientErrorCapture() {
  return null;
}
