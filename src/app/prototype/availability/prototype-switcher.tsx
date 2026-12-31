"use client";

import { useEffect, useState } from "react";

import {
  DAYS,
  STEPS,
  VARIANTS,
  type MyDays,
  type Step,
  type VariantKey,
} from "./fake-data";

export function PrototypeSwitcher({
  variant,
  step,
  isAdmin,
  myDays,
  show,
  reset,
}: {
  variant: VariantKey;
  step: Step;
  isAdmin: boolean;
  myDays: MyDays;
  show: (next: { variant?: VariantKey; step?: Step; admin?: boolean }) => void;
  reset: () => void;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const index = VARIANTS.findIndex((v) => v.key === variant);
  const cycle = (by: number) =>
    show({
      variant: VARIANTS[(index + by + VARIANTS.length) % VARIANTS.length].key,
    });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      if (event.key === "ArrowLeft") cycle(-1);
      if (event.key === "ArrowRight") cycle(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (process.env.NODE_ENV === "production") return null;

  if (!isOpen)
    return (
      <button
        className="fixed right-2 bottom-2 z-50 rounded-full bg-fuchsia-950 px-3 py-2 text-xs text-white"
        onClick={() => setIsOpen(true)}
      >
        {variant}
      </button>
    );

  const saved =
    myDays === null
      ? "no answer"
      : myDays.length === 0
        ? "none"
        : DAYS.filter((d) => myDays.includes(d.id))
            .map((d) => d.date)
            .join(", ");

  return (
    <div className="fixed bottom-2 left-1/2 z-50 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-col items-center gap-1 rounded-2xl bg-fuchsia-950 px-3 py-2 text-xs text-white shadow-xl">
      <div className="flex items-center gap-2">
        <button
          className="px-2 text-lg"
          aria-label="Previous variant"
          onClick={() => cycle(-1)}
        >
          ←
        </button>
        <b>
          {variant} ({VARIANTS[index].name})
        </b>
        <button
          className="px-2 text-lg"
          aria-label="Next variant"
          onClick={() => cycle(1)}
        >
          →
        </button>
        <button className="underline" onClick={reset}>
          reset
        </button>
        <button className="underline" onClick={() => setIsOpen(false)}>
          hide
        </button>
      </div>
      <div className="flex items-center gap-2">
        {STEPS.map((s) => (
          <button
            key={s}
            className={s === step ? "font-bold underline" : "opacity-70"}
            onClick={() => show({ step: s })}
          >
            {s}
          </button>
        ))}
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={isAdmin}
            onChange={(e) => show({ admin: e.target.checked })}
          />
          admin
        </label>
      </div>
      <div className="opacity-70">Saved for Ron: {saved}</div>
    </div>
  );
}
