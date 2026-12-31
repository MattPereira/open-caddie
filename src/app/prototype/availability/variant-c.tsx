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
  dayResults,
  MEMBER_COUNT,
  rankedDays,
  SENDER,
  shortDayName,
  WEEKENDS,
} from "./fake-data";

export function VariantC(props: VariantProps) {
  const { step, go, myDays } = props;
  const [best] = rankedDays(null);
  if (step === "email")
    return (
      <MailApp
        subject={`${best.can.length} of us can play ${shortDayName(best.day)}. Can you?`}
      >
        <p>Hi Ron,</p>
        <p>
          {answeredCount(null)} people have told us their January days.
          Here&apos;s how it looks:
        </p>
        <table className="text-center">
          <thead>
            <tr>
              <th>Saturday</th>
              <th>Sunday</th>
            </tr>
          </thead>
          <tbody>
            {WEEKENDS.map((weekend) => (
              <tr key={weekend[0].id}>
                {weekend.map((day) => (
                  <td key={day.id} className="border border-neutral-300 p-2">
                    <b>Jan {day.date}</b>
                    <br />
                    {
                      dayResults(null).find((r) => r.day.id === day.id)?.can
                        .length
                    }{" "}
                    can play
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <MailButton onClick={() => go("continue")}>Add my days</MailButton>
        <p>{SENDER}</p>
      </MailApp>
    );
  if (step === "continue")
    return <ContinuePage onContinue={() => go("days")} />;
  return (
    <AppPage>
      <CalendarPage key={myDays ? "saved" : "new"} {...props} />
    </AppPage>
  );
}

function CalendarPage({ step, go, myDays, save, isAdmin }: VariantProps) {
  const [picked, setPicked] = useState<string[] | null>(myDays);
  const isEditing = step === "days";
  const results = dayResults(isEditing ? picked : myDays);
  const [openId, setOpenId] = useState(rankedDays(myDays)[0].day.id);
  const open = results.find((r) => r.day.id === openId) ?? results[0];

  const tap = (id: string) => {
    setOpenId(id);
    if (isEditing)
      setPicked(
        picked?.includes(id)
          ? picked.filter((d) => d !== id)
          : [...(picked ?? []), id],
      );
  };
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">
          {isEditing ? "Tap the days you can play" : "Who can play in January"}
        </h1>
        <p>
          {answeredCount(isEditing ? picked : myDays)} of {MEMBER_COUNT} have
          answered
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <b className="text-center">Saturday</b>
        <b className="text-center">Sunday</b>
        {results.map(({ day, can }) => {
          const mine = (isEditing ? picked : myDays)?.includes(day.id) ?? false;
          return (
            <button
              key={day.id}
              aria-label={`${dayName(day)}, ${can.length} can play${mine ? ", including you" : ""}`}
              aria-pressed={isEditing ? mine : openId === day.id}
              onClick={() => tap(day.id)}
              className={`flex min-h-28 flex-col items-center justify-center rounded-xl border-2 p-2 ${mine ? "border-primary bg-primary/10" : ""} ${!isEditing && openId === day.id ? "ring-3 ring-ring" : ""}`}
            >
              <span className="text-2xl font-semibold">Jan {day.date}</span>
              <span className="text-base tabular-nums">
                {can.length} can play
              </span>
              <span className="text-base font-semibold text-primary">
                {mine ? "✓ You can play" : " "}
              </span>
            </button>
          );
        })}
      </div>
      {isEditing ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="xl"
              onClick={() => setPicked(DAYS.map((d) => d.id))}
            >
              Any of these
            </Button>
            <Button
              variant="outline"
              size="xl"
              aria-pressed={picked?.length === 0}
              className="aria-pressed:border-primary aria-pressed:bg-primary/10"
              onClick={() => setPicked([])}
            >
              None of these
            </Button>
          </div>
          <Button
            size="2xl"
            className="text-xl"
            disabled={picked === null}
            onClick={() => {
              save(picked ?? []);
              go("results");
            }}
          >
            Save
          </Button>
        </>
      ) : (
        <>
          <section
            aria-live="polite"
            className="flex flex-col gap-2 rounded-xl border p-4"
          >
            <h2 className="text-xl font-semibold">
              {dayName(open.day)}: {open.can.length} can play
            </h2>
            <p>{open.can.join(", ")}</p>
          </section>
          <Button variant="outline" size="xl" onClick={() => go("days")}>
            {myDays ? "Change my days" : "Choose my days"}
          </Button>
          {isAdmin && <AdminPanel myDays={myDays} />}
        </>
      )}
    </>
  );
}
