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
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { SignInMethod } from "@/lib/auth/last-sign-in-method";
import type { SignInResult } from "@/lib/auth/sign-in-code";

const loginSchema = z.object({
  email: z.email("Enter your full email, like you@example.com"),
});

const ERROR_ROOM_ON_PHONE = "max-sm:-mb-7";
const LEADING_PASSKEY_BUTTON = "relative w-full";
const LEADING_GOOGLE_BUTTON =
  "relative w-full bg-foreground text-background hover:bg-foreground/90";
const ALTERNATIVE_BUTTON =
  "relative w-full border-foreground/45 dark:border-foreground/45";

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginForm({
  defaultEmail,
  lastSignInMethod,
  isPasskeyFirst,
  onSendLink,
  onGoogleSignIn,
  onPasskeySignIn,
  isPasskeyPending,
}: {
  defaultEmail: string;
  lastSignInMethod: SignInMethod | null;
  isPasskeyFirst: boolean;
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

  const passkeyButton = (
    <Button
      size="2xl"
      variant={isPasskeyFirst ? "default" : "outline"}
      type="button"
      className={isPasskeyFirst ? LEADING_PASSKEY_BUTTON : ALTERNATIVE_BUTTON}
      disabled={isPending || isPasskeyPending}
      onClick={onPasskeySignIn}
    >
      <HugeiconsIcon icon={FingerPrintIcon} data-icon="inline-start" />
      {isPasskeyPending ? "Signing in..." : "Sign in with a passkey"}
      {lastSignInMethod === "passkey" ? <LastUsedBadge /> : null}
    </Button>
  );

  const googleForm = (
    <form action={onGoogleSignIn}>
      <GoogleButton
        disabled={isPending}
        isLeading={!isPasskeyFirst}
        isLastUsed={lastSignInMethod === "google"}
      />
    </form>
  );

  const emailForm = (
    <form
      onSubmit={form.handleSubmit(handleSubmit)}
      noValidate
      className="flex flex-col gap-4"
    >
      <Field data-invalid={!!emailError} className="gap-1">
        <FieldLabel htmlFor="email" className="sr-only">
          Email address
        </FieldLabel>
        <Input
          id="email"
          size="2xl"
          className="border-foreground/45 px-4 dark:border-foreground/45"
          autoComplete="email webauthn"
          aria-invalid={!!emailError}
          aria-describedby="email-error"
          type="email"
          placeholder="Email address"
          {...form.register("email")}
        />
        <FieldError
          id="email-error"
          className="text-base"
          errors={[emailError]}
        />
      </Field>
      <Button
        size="2xl"
        variant="outline"
        type="submit"
        className={ALTERNATIVE_BUTTON}
        disabled={isPending}
      >
        <HugeiconsIcon icon={Mail01Icon} data-icon="inline-start" />
        {isPending ? "Sending..." : "Email me a code"}
        {lastSignInMethod === "email" ? <LastUsedBadge /> : null}
      </Button>
    </form>
  );

  return (
    <div
      className={cn("flex flex-col gap-6", emailError && ERROR_ROOM_ON_PHONE)}
    >
      <h2 className="sr-only">Sign in</h2>
      <div className="flex flex-col gap-4">
        {isPasskeyFirst ? (
          <>
            {passkeyButton}
            {googleForm}
          </>
        ) : (
          <>
            {googleForm}
            {passkeyButton}
          </>
        )}
      </div>
      <FieldSeparator className="my-0 h-6 text-base">or</FieldSeparator>
      {emailForm}
    </div>
  );
}

function LastUsedBadge() {
  return (
    <Badge variant="secondary" className="absolute -top-2.5 right-3">
      Last used
    </Badge>
  );
}

function GoogleButton({
  disabled,
  isLeading,
  isLastUsed,
}: {
  disabled: boolean;
  isLeading: boolean;
  isLastUsed: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      size="2xl"
      variant={isLeading ? "default" : "outline"}
      type="submit"
      className={isLeading ? LEADING_GOOGLE_BUTTON : ALTERNATIVE_BUTTON}
      disabled={disabled || pending}
    >
      <Image src="/google.svg" alt="" width={24} height={24} />
      {pending ? "Opening Google..." : "Sign in with Google"}
      {isLastUsed ? <LastUsedBadge /> : null}
    </Button>
  );
}
