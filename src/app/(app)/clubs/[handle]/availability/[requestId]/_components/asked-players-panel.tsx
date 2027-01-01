import { useId } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { planFirstEmails } from "@/modules/availability";
import type { AskedPlayer } from "@/modules/availability/server";
import { EmailPlayers } from "./email-players";
import { HomeBar } from "../../_components/day-grid";

export function AskedPlayersPanel({
  requestId,
  requestPath,
  players,
}: {
  requestId: number;
  requestPath: string;
  players: AskedPlayer[];
}) {
  const unanswered = players.filter((player) => !player.hasAnswered);
  const answered = players.filter((player) => player.hasAnswered);

  return (
    <>
      <h1 className="sr-only">Players asked</h1>
      {unanswered.length > 0 ? (
        <EmailPlayers requestId={requestId} plan={planFirstEmails(players)} />
      ) : null}
      <PlayerGroup
        heading={`${unanswered.length} ${unanswered.length === 1 ? "hasn't" : "haven't"} answered`}
        requestPath={requestPath}
        players={unanswered}
      />
      <PlayerGroup
        heading={`${answered.length} answered`}
        requestPath={requestPath}
        players={answered}
      />
      <HomeBar />
    </>
  );
}

function PlayerGroup({
  heading,
  requestPath,
  players,
}: {
  heading: string;
  requestPath: string;
  players: AskedPlayer[];
}) {
  const headingId = useId();
  if (players.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {heading}
      </h2>
      <ul className="divide-y rounded-xl border bg-card px-4">
        {players.map((player) => {
          const note = noteFor(player);
          return (
            <li
              key={player.playerId}
              className="flex items-center justify-between gap-3 py-2"
            >
              <div className="min-w-0 leading-snug">
                <p className="font-medium">{player.name}</p>
                {note ? (
                  <p className="text-base text-muted-foreground">{note}</p>
                ) : null}
              </div>
              <Button asChild variant="outline" size="xl">
                <Link
                  href={`${requestPath}/players/${player.playerId}`}
                  aria-label={`Answer for ${player.name}`}
                >
                  Answer
                </Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function noteFor({ hasAnswered, isEmailed, hasOptedOut }: AskedPlayer) {
  const isMissed = !hasAnswered && !isEmailed;
  if (isMissed) return hasOptedOut ? "Not emailed, emails off" : "Not emailed";
  return hasOptedOut ? "Emails off" : null;
}
