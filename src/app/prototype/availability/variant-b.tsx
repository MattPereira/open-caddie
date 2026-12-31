"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { AdminPanel } from "./admin-panel";
import type { VariantProps } from "./availability-prototype";
import { AppPage, ContinuePage, MailApp, MailButton } from "./chrome";
import {
  answeredCount,
  DAYS,
  dayName,
  MEMBER_COUNT,
  rankedDays,
  SENDER,
  shortDayName,
} from "./fake-data";

export function VariantB(props: VariantProps) {
  const { step, go } = props;
  if (step === "email")
    return (
      <MailApp subject="Ron, can you play golf in January?">
        <p>
          Hi Ron, I have 8 quick yes-or-no questions about which days you can
          play.
        </p>
        <MailButton onClick={() => go("continue")}>Answer now</MailButton>
        <p>{SENDER}</p>
      </MailApp>
    );
  if (step === "continue")
    return <ContinuePage onContinue={() => go("days")} />;
  return (
    <AppPage>
      {step === "days" ? <Questions {...props} /> : <Results {...props} />}
    </AppPage>
  );
}

function Questions({ myDays, save, go }: VariantProps) {
  const [answers, setAnswers] = useState<Record<string, boolean>>(() =>
    myDays
      ? Object.fromEntries(DAYS.map((d) => [d.id, myDays.includes(d.id)]))
      : {},
  );
  const [at, setAt] = useState(myDays ? DAYS.length : 0);
  const day = DAYS[at];

  if (!day)
    return (
      <>
        <h1 className="text-2xl font-semibold">Is this right?</h1>
        <ul className="divide-y rounded-xl border">
          {DAYS.map((d, i) => (
            <li
              key={d.id}
              className="flex items-center justify-between gap-2 px-4 py-2"
            >
              <span>
                {shortDayName(d)}: <b>{answers[d.id] ? "Yes" : "No"}</b>
              </span>
              <Button
                variant="outline"
                size="xl"
                aria-label={`Change ${dayName(d)}`}
                onClick={() => setAt(i)}
              >
                Change
              </Button>
            </li>
          ))}
        </ul>
        <Button
          size="2xl"
          className="text-xl"
          onClick={() => {
            save(DAYS.filter((d) => answers[d.id]).map((d) => d.id));
            go("results");
          }}
        >
          Yes, save my days
        </Button>
      </>
    );

  const answer = (can: boolean) => {
    const next = { ...answers, [day.id]: can };
    setAnswers(next);
    setAt(DAYS.every((d) => d.id in next) ? DAYS.length : at + 1);
  };
  const answerRest = (can: boolean) => {
    setAnswers({
      ...answers,
      ...Object.fromEntries(DAYS.slice(at).map((d) => [d.id, can])),
    });
    setAt(DAYS.length);
  };
  return (
    <div className="flex flex-1 flex-col gap-6 text-center">
      <p className="text-muted-foreground">
        Day {at + 1} of {DAYS.length}
      </p>
      <h1 className="text-xl">
        Can you play on
        <span className="mt-2 block text-4xl font-semibold">{day.weekday}</span>
        <span className="block text-4xl font-semibold">
          January {day.date}?
        </span>
      </h1>
      <div className="flex flex-col gap-3">
        <Button className="h-20 text-2xl" onClick={() => answer(true)}>
          Yes, I can play
        </Button>
        <Button
          variant="outline"
          className="h-20 text-2xl"
          onClick={() => answer(false)}
        >
          No, I can&apos;t
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="xl" onClick={() => answerRest(true)}>
          Yes to the rest
        </Button>
        <Button variant="outline" size="xl" onClick={() => answerRest(false)}>
          No to the rest
        </Button>
      </div>
      {at > 0 && (
        <Button variant="link" size="xl" onClick={() => setAt(at - 1)}>
          Go back a day
        </Button>
      )}
    </div>
  );
}

function Results({ myDays, go, isAdmin }: VariantProps) {
  const [best, ...rest] = rankedDays(myDays);
  return (
    <>
      <output className="block text-center">
        {myDays
          ? "Thank you, Ron. Your days are saved."
          : "You haven't answered yet."}{" "}
        <button className="text-primary underline" onClick={() => go("days")}>
          {myDays ? "Change them" : "Answer now"}
        </button>
      </output>
      <section className="flex flex-col gap-4 rounded-xl border-2 border-primary p-5 text-center">
        <h1 className="text-xl">
          Best day so far
          <span className="mt-1 block text-3xl font-semibold">
            {dayName(best.day)}
          </span>
        </h1>
        <p>
          <b className="text-6xl tabular-nums">{best.can.length}</b>
          <br />
          can play
        </p>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 border-t pt-4 text-left">
          {best.can.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      </section>
      <p className="text-center">
        {answeredCount(myDays)} of {MEMBER_COUNT} have answered
      </p>
      <details className="rounded-xl border p-4">
        <summary className="cursor-pointer text-primary underline">
          Show the other {rest.length} days
        </summary>
        <ul className="mt-3 divide-y">
          {rest.map(({ day, can }) => (
            <li key={day.id} className="py-3">
              <p className="flex justify-between gap-2 font-semibold">
                {dayName(day)}
                <span className="tabular-nums">{can.length}</span>
              </p>
              <p className="text-base">{can.join(", ")}</p>
            </li>
          ))}
        </ul>
      </details>
      {isAdmin && <AdminPanel myDays={myDays} />}
    </>
  );
}
