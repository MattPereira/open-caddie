"use client";

import { useRouter } from "next/navigation";
import Script from "next/script";
import { useEffect, useEffectEvent, useState } from "react";

import { signInWithGoogleToken } from "@/lib/auth/one-tap-client";
import { describeSignInError, type SignInError } from "../sign-in-error";

type GoogleIdentity = {
  initialize: (options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
    auto_select: boolean;
    context: "signin";
    itp_support: boolean;
  }) => void;
  prompt: () => void;
  cancel: () => void;
};

declare const google: { accounts: { id: GoogleIdentity } };

function withGoogle(act: (identity: GoogleIdentity) => void) {
  try {
    act(google.accounts.id);
  } catch {
    return;
  }
}

export function GoogleOneTap({
  clientId,
  returnTo,
  onRefused,
}: {
  clientId: string;
  returnTo: string;
  onRefused: (error: SignInError) => void;
}) {
  const router = useRouter();
  const [isLoaded, setIsLoaded] = useState(false);

  const signIn = useEffectEvent(async (idToken: string) => {
    const result = await signInWithGoogleToken(idToken);
    if (result.ok) router.replace(returnTo);
    else onRefused(describeSignInError(result.code, result.email));
  });

  useEffect(() => {
    if (!isLoaded) return;
    withGoogle((identity) => {
      identity.initialize({
        client_id: clientId,
        callback: ({ credential }) => void signIn(credential),
        auto_select: false,
        context: "signin",
        itp_support: true,
      });
      identity.prompt();
    });
    return () => withGoogle((identity) => identity.cancel());
  }, [isLoaded, clientId]);

  return (
    <Script
      src="https://accounts.google.com/gsi/client"
      strategy="lazyOnload"
      onReady={() => setIsLoaded(true)}
    />
  );
}
