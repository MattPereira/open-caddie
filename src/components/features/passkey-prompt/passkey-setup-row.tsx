"use client";

import { useEffect, useState } from "react";
import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { hasBuiltInAuthenticator } from "@/lib/auth/passkey-client";
import { PasskeySetupScreen } from "./passkey-setup-screen";

export function PasskeySetupRow({ playerId }: { playerId: string }) {
  const [isAvailable, setIsAvailable] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    void hasBuiltInAuthenticator().then(setIsAvailable);
  }, []);

  if (!isAvailable) return null;
  return (
    <section
      aria-label="Faster sign-in"
      className="flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center"
    >
      <div className="flex flex-1 items-center gap-3">
        <HugeiconsIcon
          icon={FingerPrintIcon}
          className="size-8 shrink-0"
          aria-hidden
        />
        <p className="text-base font-medium text-balance">
          Sign in with your face or fingerprint next time
        </p>
      </div>
      <Button size="xl" variant="secondary" onClick={() => setIsOpen(true)}>
        Set it up
      </Button>
      {isOpen ? (
        <PasskeySetupScreen
          playerId={playerId}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </section>
  );
}
