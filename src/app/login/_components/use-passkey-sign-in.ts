"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState, useTransition } from "react";

import {
  signInWithPasskey,
  signInWithSuggestedPasskey,
} from "@/lib/auth/passkey-client";
import type { SignInResult } from "@/lib/auth/sign-in-code";

export function usePasskeySignIn({
  returnTo,
  isOffered,
  onRefused,
}: {
  returnTo: string;
  isOffered: boolean;
  onRefused: (error: string) => void;
}) {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isLeaving, startLeaving] = useTransition();
  const [refusals, setRefusals] = useState(0);

  function finish(result: SignInResult) {
    if (result.ok) {
      startLeaving(() => router.replace(returnTo));
      return;
    }
    onRefused(result.error);
    setRefusals((count) => count + 1);
  }

  const finishSuggested = useEffectEvent(finish);

  useEffect(() => {
    if (!isOffered) return;
    let isCurrent = true;
    void signInWithSuggestedPasskey().then((result) => {
      if (isCurrent && result) finishSuggested(result);
    });
    return () => {
      isCurrent = false;
    };
  }, [isOffered, refusals]);

  async function signIn() {
    setIsAsking(true);
    const result = await signInWithPasskey();
    setIsAsking(false);
    finish(result);
  }

  return { signIn, isPending: isAsking || isLeaving };
}
