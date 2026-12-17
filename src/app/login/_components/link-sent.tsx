"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { SendLinkResult } from "./login-form";

export function LinkSent({
  email,
  onSendAgain,
  onChangeEmail,
}: {
  email: string;
  onSendAgain: () => Promise<SendLinkResult>;
  onChangeEmail: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [isPending, startTransition] = useTransition();
  const [resendMessage, setResendMessage] = useState("");

  useEffect(() => headingRef.current?.focus(), []);

  function sendAgain() {
    setResendMessage("");
    startTransition(async () => {
      const result = await onSendAgain();
      setResendMessage(
        result.ok ? "Sent. Open the newest email." : result.error,
      );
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
          We sent a sign-in link to{" "}
          <span className="font-semibold wrap-anywhere">{email}</span>
        </p>
      </div>
      <ol className="flex list-decimal flex-col gap-3 pl-6 text-lg marker:font-semibold">
        <li>Open your email on this device.</li>
        <li>
          Find the email from{" "}
          <span className="font-semibold wrap-anywhere">
            auth@login.opencaddie.app
          </span>
        </li>
        <li>Tap the link in it to sign in.</li>
      </ol>
      <p className="text-base text-muted-foreground">
        Don&apos;t see it? Wait a minute, then look in your spam or junk folder.
        The link works once and lasts 24 hours.
      </p>
      <div className="flex flex-col gap-3">
        <Button
          size="2xl"
          variant="outline"
          className="border-foreground/45 dark:border-foreground/45"
          onClick={sendAgain}
          disabled={isPending}
        >
          {isPending ? "Sending..." : "Send the link again"}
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
