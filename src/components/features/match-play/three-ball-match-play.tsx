import {
  MatchPlayCardRow,
  MatchPlayRules,
  MatchPlaySection,
  MatchPlayTable,
  type MatchPlayView,
} from "./match-play-shared";

export function ThreeBallMatchPlayContent({
  matches,
}: {
  matches: MatchPlayView[];
}) {
  return (
    <>
      <MatchPlayRules>
        Three-ball match play is three singles matches played at the same time.
        Each player plays one match against each of the other two players: A vs
        B, A vs C, and B vs C. Each match is scored independently using singles
        match play.
      </MatchPlayRules>
      <div className="grid grid-cols-1 gap-6">
        {matches.map((matchPlay) => {
          return (
            <section
              key={JSON.stringify(matchPlay.sides.map((side) => side.id))}
              className="grid gap-3"
            >
              <MatchPlaySection title="Match Play">
                <MatchPlayCardRow matchPlay={matchPlay} />
              </MatchPlaySection>
              <MatchPlayTable holes={matchPlay.holes} sides={matchPlay.sides} />
            </section>
          );
        })}
      </div>
    </>
  );
}
