import { displayName, getInitials } from "@/modules/players";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  MatchPlayCardRow,
  MatchPlayRules,
  MatchPlaySection,
  MatchPlayTable,
  type MatchPlaySideCardProps,
  type MatchPlaySideView,
  type MatchPlayView,
} from "./match-play-shared";

export function FourBallMatchPlayContent({
  matchPlay,
}: {
  matchPlay: MatchPlayView;
}) {
  return (
    <>
      <MatchPlayRules>
        Four-ball match play compares each team&apos;s best net score hole by
        hole. The lowest-handicap player gets no strokes. Other players get 90%
        of their handicap difference, applied one stroke at a time on the
        hardest handicap holes.
      </MatchPlayRules>
      <MatchPlaySection title="Four-Ball">
        <MatchPlayCardRow
          matchPlay={matchPlay}
          renderSideCard={(props) => (
            <FourBallTeamCard key={props.side.id} {...props} />
          )}
        />
      </MatchPlaySection>
      <MatchPlayTable holes={matchPlay.holes} sides={matchPlay.sides} />
    </>
  );
}

function FourBallTeamCard({
  side: team,
  sideIndex,
  secondary,
  primaryValue,
  primaryLabel,
  tone,
}: MatchPlaySideCardProps) {
  return (
    <Card className="overflow-hidden py-0">
      <CardContent className="flex min-h-20 items-center gap-3 px-0">
        <FourBallTeamAvatarPair team={team} />
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="truncate text-base font-medium">{`Team ${String.fromCharCode(65 + sideIndex)}`}</div>
          <div className="truncate text-sm leading-snug text-muted-foreground">
            {secondary}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end justify-center pr-3 leading-none">
          <span
            className={cn(
              "text-base tabular-nums",
              tone === "winning" &&
                "font-medium text-emerald-600 dark:text-emerald-500",
              tone === "losing" && "font-medium text-red-600 dark:text-red-500",
            )}
          >
            {primaryValue}
          </span>
          {primaryLabel ? (
            <span className="text-sm text-muted-foreground">
              {primaryLabel}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function FourBallTeamAvatarPair({ team }: { team: MatchPlaySideView }) {
  return (
    <div className="flex h-20 shrink-0">
      {team.rounds.slice(0, 2).map((round, i, arr) => {
        const name = displayName({ ...round, email: null });
        const isFirst = i === 0;
        const isLast = i === arr.length - 1;
        return (
          <div
            key={round.id}
            className={cn(
              "size-20 overflow-hidden",
              isFirst && "rounded-tl-xl rounded-bl-xl",
              isLast && "rounded-tr-xl rounded-br-xl",
            )}
          >
            <Avatar className="size-full rounded-none after:hidden">
              {round.image ? (
                <AvatarImage
                  src={round.image}
                  alt={name}
                  className="rounded-none"
                />
              ) : null}
              <AvatarFallback className="rounded-none text-base">
                {getInitials({ ...round, email: null })}
              </AvatarFallback>
            </Avatar>
          </div>
        );
      })}
    </div>
  );
}
