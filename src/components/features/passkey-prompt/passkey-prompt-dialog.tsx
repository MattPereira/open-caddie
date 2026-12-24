"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import {
  ALREADY_ADDED,
  addPasskey,
  hasBuiltInAuthenticator,
} from "@/lib/auth/passkey-client";
import type { PasskeyOffer } from "@/lib/auth/passkey-offer";
import { isPromptDue, rememberAnswered, rememberShown } from "./prompt-memory";

const CONFIRMATION_MS = 2500;

export function PasskeyPromptDialog({ playerId, signInId }: PasskeyOffer) {
  const isOnboarding = usePathname() === "/onboarding";
  const [isOpen, setIsOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOnboarding || !isPromptDue({ playerId, signInId })) return;
    let isCurrent = true;
    void hasBuiltInAuthenticator().then((isAvailable) => {
      if (!isCurrent || !isAvailable) return;
      rememberShown(signInId);
      setIsOpen(true);
    });
    return () => {
      isCurrent = false;
    };
  }, [isOnboarding, playerId, signInId]);

  useEffect(() => {
    if (!isAdded) return;
    const timer = setTimeout(() => setIsOpen(false), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [isAdded]);

  async function add() {
    setError("");
    setIsAdding(true);
    const result = await addPasskey();
    setIsAdding(false);
    if (result.ok || result.error === ALREADY_ADDED) rememberAnswered(playerId);
    if (result.ok) setIsAdded(true);
    else setError(result.error);
  }

  function decline() {
    rememberAnswered(playerId);
    setIsOpen(false);
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent showCloseButton={false}>
        {isAdded ? (
          <DialogHeader aria-live="polite">
            <DialogTitle>Passkey added</DialogTitle>
            <DialogDescription className="text-base">
              Use it the next time you sign in.
            </DialogDescription>
          </DialogHeader>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Sign in faster next time</DialogTitle>
              <DialogDescription className="text-base">
                Use your face, fingerprint or screen lock instead of waiting for
                an email.
              </DialogDescription>
            </DialogHeader>
            <FieldError errors={error ? [{ message: error }] : []} />
            <DialogFooter>
              {error === ALREADY_ADDED ? (
                <Button size="xl" onClick={() => setIsOpen(false)}>
                  Done
                </Button>
              ) : (
                <>
                  <Button variant="outline" size="xl" onClick={decline}>
                    Not now
                  </Button>
                  <Button autoFocus size="xl" disabled={isAdding} onClick={add}>
                    <HugeiconsIcon
                      icon={FingerPrintIcon}
                      data-icon="inline-start"
                    />
                    {isAdding ? "Adding..." : "Add a passkey"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
