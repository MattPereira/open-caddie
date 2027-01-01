import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageContent } from "@/components/layout/page-content";
import { AnswerForPlayer } from "../../_components/answer-for-player";
import { PLAYERS_TAB } from "../../_components/request-tabs";
import { loadRequest } from "../../_lib/load-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Answer for a Player" };

export default async function AnswerForPlayerPage({
  params,
}: {
  params: Promise<{ handle: string; requestId: string; playerId: string }>;
}) {
  const { playerId, ...requestParams } = await params;
  const { club, request, requestPath } = await loadRequest(requestParams);
  const { id, days, askedPlayers } = request;
  const player = askedPlayers?.find((asked) => asked.playerId === playerId);
  if (!player) notFound();
  if (days.length === 0) redirect(requestPath);

  return (
    <PageContent className="max-w-xl text-lg">
      <AnswerForPlayer
        key={playerId}
        clubId={club.id}
        requestId={id}
        days={days}
        player={player}
        returnPath={`${requestPath}?tab=${PLAYERS_TAB}`}
      />
    </PageContent>
  );
}
