import { NextResponse } from "next/server";

import { courseScorecardImporter } from "@/modules/courses/server";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  await courseScorecardImporter.cleanupSystem();
  return NextResponse.json({ ok: true });
}
