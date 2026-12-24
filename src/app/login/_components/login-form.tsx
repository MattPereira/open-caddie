"use client";

import { useTransition } from "react";
import { useFormStatus } from "react-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import Image from "next/image";
import { HugeiconsIcon } from "@hugeicons/react";
import { FingerPrintIcon, Mail01Icon } from "@hugeicons/core-free-icons";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import type { SignInResult } from "@/lib/auth/sign-in-code";

const loginSchema = z.object({
  email: z.email("Enter your full email address, like you@example.com"),
});

const ALTERNATIVE_BUTTON =
  "relative w-full border-foreground/45 dark:border-foreground/45";
const ON_BUTTON_EDGE = "absolute -top-2.5 right-3";

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm({
  defaultEmail,
  lastSignInMethod,
  onSendLink,
  onGoogleSignIn,
  onPasskeySignIn,
  isPasskeyPending,
}: {
  defaultEmail: string;
  lastSignInMethod: SignInMethod | null;
  onSendLink: (email: string) => Promise<SignInResult>;
  onGoogleSignIn: () => Promise<void>;
  onPasskeySignIn: () => void;
  isPasskeyPending: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: defaultEmail },
  });

  const emailError = form.formState.errors.email;

  function handleSubmit({ email }: LoginFormValues) {
    startTransition(async () => {
      const result = await onSendLink(email);
      if (!result.ok) form.setError("email", { message: result.error });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
        <FieldGroup>
          <div className="flex flex-col gap-1.5 text-center">
            <h2 className="text-2xl font-semibold">Sign in</h2>
            <p id="email-help" className="text-base text-muted-foreground">
              We&apos;ll email you a link. No password needed.
            </p>
          </div>
          <Field data-invalid={!!emailError}>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="email" className="text-base">
                Email
              </FieldLabel>
              {lastSignInMethod === "email" ? <LastUsedBadge /> : null}
            </div>
            <Input
              id="email"
              size="2xl"
              className="border-foreground/45 px-4 dark:border-foreground/45"
              autoComplete="email webauthn"
              aria-invalid={!!emailError}
              aria-describedby="email-help email-error"
              type="email"
              placeholder="you@example.com"
              {...form.register("email")}
            />
            <FieldError
              id="email-error"
              className="text-base"
              errors={[emailError]}
            />
          </Field>
          <Button size="2xl" type="submit" disabled={isPending}>
            <HugeiconsIcon icon={Mail01Icon} data-icon="inline-start" />
            {isPending ? "Sending..." : "Email me a sign-in link"}
          </Button>
        </FieldGroup>
      </form>
      <FieldSeparator className="my-0 h-6 text-base">or</FieldSeparator>
      <div className="flex flex-col gap-4">
        <form action={onGoogleSignIn}>
          <GoogleButton
            disabled={isPending}
            isLastUsed={lastSignInMethod === "google"}
          />
        </form>
        <Button
          size="2xl"
          variant="outline"
          type="button"
          className={ALTERNATIVE_BUTTON}
          disabled={isPending || isPasskeyPending}
          onClick={onPasskeySignIn}
        >
          <HugeiconsIcon icon={FingerPrintIcon} data-icon="inline-start" />
          {isPasskeyPending ? "Signing in..." : "Sign in with a passkey"}
          {lastSignInMethod === "passkey" ? (
            <LastUsedBadge className={ON_BUTTON_EDGE} />
          ) : null}
        </Button>
      </div>
    </div>
  );
}

function LastUsedBadge({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" className={className}>
      Last used
    </Badge>
  );
}

function GoogleButton({
  disabled,
  isLastUsed,
}: {
  disabled: boolean;
  isLastUsed: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      size="2xl"
      variant="outline"
      type="submit"
      className={ALTERNATIVE_BUTTON}
      disabled={disabled || pending}
    >
      <Image src="/google.svg" alt="" width={24} height={24} />
      {pending ? "Opening Google..." : "Sign in with Google"}
      {isLastUsed ? <LastUsedBadge className={ON_BUTTON_EDGE} /> : null}
    </Button>
  );
}
