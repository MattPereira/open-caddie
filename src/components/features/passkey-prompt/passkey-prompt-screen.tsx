"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { hasBuiltInAuthenticator } from "@/lib/auth/passkey-client";
import type { PasskeyOffer } from "@/lib/auth/passkey-offer";
import { PasskeySetupScreen } from "./passkey-setup-screen";
import { isPromptDue, rememberDeclined, rememberShown } from "./prompt-memory";

export function PasskeyPromptScreen({ playerId, signInId }: PasskeyOffer) {
  const isOnboarding = usePathname() === "/onboarding";
  const [isOpen, setIsOpen] = useState(false);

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

  if (!isOpen) return null;
  return (
    <PasskeySetupScreen
      playerId={playerId}
      onClose={({ isSetUp }) => {
        if (!isSetUp) rememberDeclined(playerId);
        setIsOpen(false);
      }}
    />
  );
}
