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
} from "./fake-data";

export function VariantA(props: VariantProps) {
  const { step, go } = props;
  if (step === "email")
    return (
      <MailApp subject="Which days can you play in January?">
        <p>Hi Ron,</p>
        <p>
          We&apos;re planning our next Tournament for a Saturday or Sunday in
          January. Which days could you play?
        </p>
        <MailButton onClick={() => go("continue")}>Choose my days</MailButton>
        <p>You aren&apos;t signing up yet. This just helps us pick a day.</p>
        <p>
          Trouble with the button? Reply with your days and I&apos;ll enter them
          for you.
        </p>
        <p>{SENDER}</p>
      </MailApp>
    );
  if (step === "continue")
    return <ContinuePage onContinue={() => go("days")} />;
  return (
    <AppPage>
      {step === "days" ? <Days {...props} /> : <Results {...props} />}
    </AppPage>
  );
}

function Days({ myDays, save, go }: VariantProps) {
  const [picked, setPicked] = useState<string[] | null>(myDays);
  const toggle = (id: string) =>
    setPicked(
      picked?.includes(id)
        ? picked.filter((d) => d !== id)
        : [...(picked ?? []), id],
    );
  const count = picked?.length ?? 0;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Which days can you play?</h1>
        <p>Tap every day you could play. Then press Save.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {DAYS.map((day) => {
          const on = picked?.includes(day.id) ?? false;
          return (
            <li key={day.id}>
              <label
                className={`flex min-h-16 w-full cursor-pointer items-center gap-4 rounded-xl border-2 px-4 text-left text-xl has-focus-visible:ring-3 has-focus-visible:ring-ring ${on ? "border-primary bg-primary/10 font-semibold" : ""}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() => toggle(day.id)}
                />
                <span
                  aria-hidden
                  className={`grid size-8 shrink-0 place-items-center rounded-md border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground"}`}
                >
                  {on && "✓"}
                </span>
                {dayName(day)}
              </label>
            </li>
          );
        })}
      </ul>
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
      <div className="flex flex-col gap-2">
        <p className="text-center">
          {picked === null
            ? "Nothing picked yet"
            : count === 0
              ? "You can't play any of these days"
              : `You can play ${count} ${count === 1 ? "day" : "days"}`}
        </p>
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
      </div>
    </>
  );
}

function Results({ myDays, go, isAdmin }: VariantProps) {
  const mine = DAYS.filter((d) => myDays?.includes(d.id));
  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl bg-muted p-4">
        {myDays ? (
          <p>
            <b>Your days are saved.</b>{" "}
            {mine.length
              ? `You can play ${mine.map((d) => `${d.weekday.slice(0, 3)} ${d.date}`).join(", ")}.`
              : "You can't play any of these days."}
          </p>
        ) : (
          <p>
            <b>You haven&apos;t answered yet.</b>
          </p>
        )}
        <Button variant="outline" size="xl" onClick={() => go("days")}>
          {myDays ? "Change my days" : "Choose my days"}
        </Button>
      </section>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Best days so far</h1>
        <p>
          {answeredCount(myDays)} of {MEMBER_COUNT} have answered
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {rankedDays(myDays).map(({ day, can, cannot }) => (
          <li key={day.id} className="rounded-xl border">
            <details>
              <summary
                aria-label={`${dayName(day)}, ${can.length} can play. See who`}
                className="flex min-h-16 cursor-pointer items-center justify-between gap-3 px-4 py-2"
              >
                <span>
                  <span className="block text-xl font-medium">
                    {dayName(day)}
                  </span>
                  <span className="text-base text-primary underline">
                    See who
                  </span>
                </span>
                <span className="text-right">
                  <b className="text-3xl tabular-nums">{can.length}</b>
                  <br />
                  <span className="text-base">can play</span>
                </span>
              </summary>
              <div className="flex flex-col gap-2 border-t p-4">
                <p>
                  <b>Can play:</b> {can.join(", ")}
                </p>
                <p>
                  <b>Can&apos;t play:</b> {cannot.join(", ")}
                </p>
              </div>
            </details>
          </li>
        ))}
      </ol>
      {isAdmin && <AdminPanel myDays={myDays} />}
    </>
  );
}
