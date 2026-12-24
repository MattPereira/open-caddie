"use client";

import { useState } from "react";

import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { signInWithEmail, signInWithGoogle } from "../actions";
import type { SignInError } from "../sign-in-error";
import { LinkSent } from "./link-sent";
import { LoginForm, type SendLinkResult } from "./login-form";

export function LoginPageForm({
  returnTo,
  authError,
  lastSignInMethod,
}: {
  returnTo: string;
  lastSignInMethod: SignInMethod | null;
  authError: SignInError | undefined;
}) {
  const [email, setEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [shownError, setShownError] = useState(authError);

  async function sendLink(to: string): Promise<SendLinkResult> {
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
      {isSent ? (
        <LinkSent
          email={email}
          onSendAgain={() => sendLink(email)}
          onChangeEmail={() => setIsSent(false)}
        />
      ) : (
        <LoginForm
          defaultEmail={email}
          lastSignInMethod={lastSignInMethod}
          onSendLink={sendLink}
          onGoogleSignIn={signInWithGoogle.bind(null, returnTo)}
        />
      )}
    </div>
  );
}
