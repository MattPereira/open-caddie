"use client";

import { unstable_rethrow } from "next/navigation";
import { useState } from "react";

import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  signInWithEmail,
  signInWithEmailCode,
  signInWithGoogle,
} from "../actions";
import type { SignInError } from "../sign-in-error";
import { GoogleOneTap } from "./google-one-tap";
import { LinkSent } from "./link-sent";
import type { SignInResult } from "@/lib/auth/sign-in-code";
import { LoginForm } from "./login-form";
import { usePasskeySignIn } from "./use-passkey-sign-in";

export function LoginPageForm({
  returnTo,
  authError,
  lastSignInMethod,
  isPasskeyFirst,
  oneTapClientId,
}: {
  returnTo: string;
  oneTapClientId: string | null;
  lastSignInMethod: SignInMethod | null;
  isPasskeyFirst: boolean;
  authError: SignInError | undefined;
}) {
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [shownError, setShownError] = useState(authError);

  const passkey = usePasskeySignIn({
    returnTo,
    isOffered: !isSent,
    onRefused: (description) =>
      setShownError({ title: "We couldn't use a passkey", description }),
  });

  async function sendLink(to: string): Promise<SignInResult> {
    setShownError(undefined);
    try {
      const result = await signInWithEmail(to, returnTo);
      if (result.ok) {
        setEmail(to);
        setIsSent(true);
      }
      return result;
    } catch {
      return {
        ok: false,
        error: "We couldn't send the email. Please try again.",
      };
    }
  }

  async function signInWithCode(code: string): Promise<SignInResult> {
    try {
      return await signInWithEmailCode(email, code, returnTo);
    } catch (error) {
      unstable_rethrow(error);
      return {
        ok: false,
        error: "We couldn't sign you in. Please try again.",
      };
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {shownError ? (
        <Alert variant="error" className="px-4 py-3 text-base">
          <AlertTitle className="wrap-anywhere">{shownError.title}</AlertTitle>
          <AlertDescription className="text-base">
            {shownError.description}
          </AlertDescription>
        </Alert>
      ) : null}
      {oneTapClientId && !isSent ? (
        <GoogleOneTap
          clientId={oneTapClientId}
          returnTo={returnTo}
          onRefused={setShownError}
        />
      ) : null}
      {isSent ? (
        <LinkSent
          email={email}
          onSendAgain={() => sendLink(email)}
          onSignInWithCode={signInWithCode}
          onChangeEmail={() => setIsSent(false)}
        />
      ) : (
        <LoginForm
          defaultEmail={email}
          lastSignInMethod={lastSignInMethod}
          isPasskeyFirst={isPasskeyFirst}
          onSendLink={sendLink}
          onGoogleSignIn={signInWithGoogle.bind(null, returnTo)}
          onPasskeySignIn={() => {
            setShownError(undefined);
            void passkey.signIn();
          }}
          isPasskeyPending={passkey.isPending}
        />
      )}
    </div>
  );
}
