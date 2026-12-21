import { NextResponse } from "next/server";

import { getPlayerCount } from "@/modules/players/server";

export async function GET() {
  return NextResponse.json(
    { players: await getPlayerCount() },
    {
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=86400",
      },
    },
  );
}
