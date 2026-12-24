"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SIGN_IN_CODE_MINUTES, SIGN_IN_LINK_HOURS } from "@/lib/auth/lifetimes";
import { isSignInCode, typedSignInCode } from "@/lib/auth/sign-in-code-format";
import type { SendLinkResult } from "./login-form";

export function LinkSent({
  email,
  onSendAgain,
  onSignInWithCode,
  onChangeEmail,
}: {
  email: string;
  onSendAgain: () => Promise<SendLinkResult>;
  onSignInWithCode: (code: string) => Promise<SendLinkResult>;
  onChangeEmail: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isPending, startTransition] = useTransition();
  const [isSigningIn, startSignIn] = useTransition();
  const [resendMessage, setResendMessage] = useState("");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");

  useEffect(() => headingRef.current?.focus(), []);

  function sendAgain() {
    setResendMessage("");
    startTransition(async () => {
      const result = await onSendAgain();
      setResendMessage(
        result.ok ? "Sent. Use the code in the newest email." : result.error,
      );
    });
  }

  function signInWithCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = typedSignInCode(code);
    if (!isSignInCode(typed)) {
      setCodeError("Enter the 6-digit code from the email.");
      return;
    }
    setCodeError("");
    startSignIn(async () => {
      const result = await onSignInWithCode(typed);
      if (!result.ok) setCodeError(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5 text-center">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          Check your email
        </h2>
        <p className="text-lg">
          We sent a sign-in link and code to{" "}
          <span className="font-semibold wrap-anywhere">{email}</span>
        </p>
      </div>
      <ol className="flex list-decimal flex-col gap-3 pl-6 text-lg marker:font-semibold">
        <li>
          Find the email from{" "}
          <span className="font-semibold wrap-anywhere">
            auth@login.opencaddie.app
          </span>
        </li>
        <li>Type its code below, or tap its link on this device.</li>
      </ol>
      <form
        onSubmit={signInWithCode}
        noValidate
        className="flex flex-col gap-3"
      >
        <Field data-invalid={!!codeError}>
          <FieldLabel htmlFor="code" className="text-base">
            Code from the email
          </FieldLabel>
          <Input
            id="code"
            name="code"
            size="2xl"
            className="border-foreground/45 px-4 text-center indent-[0.3em] font-mono text-2xl tracking-[0.3em] dark:border-foreground/45"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123456"
            aria-invalid={!!codeError}
            aria-describedby="code-error"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <FieldError
            id="code-error"
            className="text-base"
            errors={codeError ? [{ message: codeError }] : []}
          />
        </Field>
        <Button size="2xl" type="submit" disabled={isSigningIn}>
          {isSigningIn ? "Signing in..." : "Sign in with code"}
        </Button>
      </form>
      <p className="text-base text-muted-foreground">
        Don&apos;t see it? Wait a minute, then look in your spam or junk folder.
        The code lasts {SIGN_IN_CODE_MINUTES} minutes. The link works once and
        lasts {SIGN_IN_LINK_HOURS} hours.
      </p>
      <div className="flex flex-col gap-3">
        <Button
          size="2xl"
          variant="outline"
          className="border-foreground/45 dark:border-foreground/45"
          onClick={sendAgain}
          disabled={isPending}
        >
          {isPending ? "Sending..." : "Send the email again"}
        </Button>
        <output className="text-center text-base empty:hidden">
          {resendMessage}
        </output>
        <Button size="2xl" variant="ghost" onClick={onChangeEmail}>
          Use a different email
        </Button>
      </div>
    </div>
  );
}
