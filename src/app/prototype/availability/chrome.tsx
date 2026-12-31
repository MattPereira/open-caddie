"use client";

import { Button } from "@/components/ui/button";
import { CLUB, SENDER } from "./fake-data";

export function MailApp({
  subject,
  children,
}: {
  subject: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-1 bg-neutral-200 p-3 text-neutral-900 sm:p-8">
      <article className="mx-auto max-w-xl overflow-hidden rounded-xl bg-white">
        <header className="flex flex-col gap-2 border-b border-neutral-200 p-5">
          <h1 className="text-xl font-semibold">{subject}</h1>
          <p className="text-sm text-neutral-600">
            <b className="text-neutral-900">
              {SENDER}, {CLUB}
            </b>
            <br />
            to Ron · Mon, Jan 4
          </p>
        </header>
        <div className="flex flex-col gap-5 p-5 text-lg leading-relaxed">
          {children}
        </div>
      </article>
    </main>
  );
}

export function MailButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg bg-[#007a55] px-6 py-4 text-xl font-bold text-white"
    >
      {children}
    </button>
  );
}

export function ContinuePage({ onContinue }: { onContinue: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-8 p-6 text-center">
      <p className="font-brand text-5xl">Open Caddie</p>
      <h1 className="text-2xl font-semibold text-balance">
        Tell the Club which days you can play golf
      </h1>
      <Button size="2xl" className="w-full text-xl" onClick={onContinue}>
        Continue
      </Button>
    </main>
  );
}

export function AppPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex h-14 items-center justify-center border-b font-brand text-[1.625rem]">
        Open Caddie
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 p-4 text-lg sm:p-8">
        {children}
      </main>
    </>
  );
}
