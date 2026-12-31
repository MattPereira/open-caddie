"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { notAnswered, type MyDays } from "./fake-data";

export function AdminPanel({ myDays }: { myDays: MyDays }) {
  const [message, setMessage] = useState<string | null>(null);
  const names = notAnswered(myDays);
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4">
      <h2 className="text-xl font-semibold">
        {names.length} haven&apos;t answered
      </h2>
      <Button
        size="xl"
        onClick={() =>
          setMessage(`Prototype: this would email ${names.length} Players.`)
        }
      >
        Remind those who haven&apos;t answered
      </Button>
      {message && <output className="text-base">{message}</output>}
      <ul className="divide-y">
        {names.map((name) => (
          <li
            key={name}
            className="flex items-center justify-between gap-2 py-2"
          >
            {name}
            <Button
              variant="outline"
              size="lg"
              onClick={() =>
                setMessage(
                  `Prototype: this would open the days page for ${name}.`,
                )
              }
            >
              Answer for them
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
