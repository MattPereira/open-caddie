"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { addRememberedPasskey } from "@/components/features/passkey-prompt/add-remembered-passkey";
import { removePasskey } from "../../actions";

type ShownPasskey = { id: string; name: string; addedOn: string };

export function PasskeysCard({
  playerId,
  passkeys,
}: {
  playerId: string;
  passkeys: ShownPasskey[];
}) {
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const [isRemoving, startRemoving] = useTransition();
  const [error, setError] = useState("");

  async function add() {
    setError("");
    setIsAdding(true);
    const result = await addRememberedPasskey(playerId);
    setIsAdding(false);
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  function remove(id: string) {
    setError("");
    startRemoving(async () => {
      try {
        const result = await removePasskey(id);
        if (!result.ok) setError(result.error);
      } catch {
        setError("We couldn't remove that passkey. Please try again.");
      }
    });
  }

  return (
    <Card id="passkeys" className="scroll-mt-4 py-3">
      <CardHeader className="px-3">
        <CardTitle>Passkeys</CardTitle>
        <CardDescription>
          Sign in with your face, fingerprint or screen lock, with no email to
          wait for.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-3">
        {passkeys.length > 0 ? (
          <ul className="divide-y">
            {passkeys.map(({ id, name, addedOn }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-3 py-2"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="text-base font-medium wrap-anywhere">
                    {name}
                  </span>
                  <span className="text-muted-foreground">Added {addedOn}</span>
                </div>
                <Button
                  variant="destructive"
                  size="xl"
                  aria-label={`Remove ${name}, added ${addedOn}`}
                  disabled={isRemoving}
                  onClick={() => remove(id)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <Button
          variant="secondary"
          size="xl"
          className="w-full sm:w-auto sm:self-start"
          disabled={isAdding}
          onClick={add}
        >
          <HugeiconsIcon icon={FingerPrintIcon} data-icon="inline-start" />
          {isAdding ? "Adding..." : "Add a passkey"}
        </Button>
        <FieldError errors={error ? [{ message: error }] : []} />
      </CardContent>
    </Card>
  );
}
