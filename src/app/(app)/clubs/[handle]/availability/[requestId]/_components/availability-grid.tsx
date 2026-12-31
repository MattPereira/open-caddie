"use client";

import { answerAvailabilityRequest } from "@/app/(app)/clubs/actions";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatDate } from "@/lib/dates";
import { fullestDay, headcount, monthsOf } from "@/modules/availability";
import { AnswerDays } from "./answer-days";
import {
  BottomBar,
  LeaveButton,
  playersText,
  type GridRequest,
  type RequestDay,
} from "./day-grid";

const HOME = { href: "/", label: "Go to Home" };

export function AvailabilityGrid({
  clubName,
  request,
  children,
}: {
  clubName: string;
  request: GridRequest;
  children?: React.ReactNode;
}) {
  const { viewer } = request;
  return viewer ? (
    <AnswerDays
      days={request.days}
      player={viewer}
      wording={{
        title: "Your Availability",
        hint: "Tap the days you can play.",
        noneOfThese: "I can't play any of these",
        playerLabel: "you",
      }}
      leave={HOME}
      saveAnswer={(canPlayDays) =>
        answerAvailabilityRequest({ requestId: request.id, canPlayDays })
      }
    >
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Who can play</h2>
        <WhoCanPlay request={request} />
      </section>
      {children}
    </AnswerDays>
  ) : (
    <>
      <h1 className="text-2xl font-semibold">
        Who can play in {monthsOf(request.days)}
      </h1>
      <WhoCanPlay request={request} />
      <p>
        Only {clubName}&apos;s Club Members and past Guests can add their days.
      </p>
      {children}
      <BottomBar>
        <LeaveButton {...HOME} />
      </BottomBar>
    </>
  );
}

function WhoCanPlay({
  request: { days, answeredCount, askedCount },
}: {
  request: GridRequest;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-base text-muted-foreground">
        {answeredCount} of {askedCount} players have answered so far
      </p>
      <Accordion
        type="single"
        collapsible
        defaultValue={fullestDay(days)?.day}
        className="rounded-xl border bg-card px-4"
      >
        {days.map((day) => (
          <AccordionItem
            key={day.day}
            value={day.day}
            className="scroll-mb-24"
            onAnimationEnd={({ currentTarget }) => {
              if (currentTarget.dataset.state === "open") {
                currentTarget.scrollIntoView({
                  block: "nearest",
                  behavior: "smooth",
                });
              }
            }}
          >
            <AccordionTrigger className="min-h-14 items-center gap-3 text-lg">
              {formatDate(day.day, "weekdayMonthDay")}
              <span className="flex-1 text-right text-base font-normal text-muted-foreground tabular-nums">
                {playersText(headcount(day))}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-4 text-lg">
              <PlayerNames players={day.canPlay} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function PlayerNames({ players }: { players: RequestDay["canPlay"] }) {
  if (players.length === 0) return <p>Nobody yet</p>;
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
      {players.map(({ playerId, name, enteredBy }) => (
        <li key={playerId} className="leading-snug">
          {name}
          {enteredBy ? (
            <span className="block text-base text-muted-foreground">
              entered by {enteredBy}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
