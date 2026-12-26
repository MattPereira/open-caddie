"use client";

import { useEffect, useState } from "react";
import { FingerPrintIcon } from "@hugeicons/core-free-icons";

import { OfferRow } from "@/components/generic/offer-row";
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
    <OfferRow
      label="Faster sign-in"
      icon={FingerPrintIcon}
      text="Sign in with your face or fingerprint next time"
      action={
        <Button
          size="xl"

          className="min-w-24"
          onClick={() => setIsOpen(true)}
        >
          Set it up
        </Button>
      }
    >
      {isOpen ? (
        <PasskeySetupScreen
          playerId={playerId}
          onClose={() => setIsOpen(false)}
        />
      ) : null}
    </OfferRow>
  );
}
