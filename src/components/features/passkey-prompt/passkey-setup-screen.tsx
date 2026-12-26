"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FingerPrintIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { siteName } from "@/lib/site";
import {
  SignInScene,
  signInSceneClassName,
} from "@/components/features/sign-in/sign-in-scene";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { addRememberedPasskey } from "./add-remembered-passkey";

export function PasskeySetupScreen({
  playerId,
  onClose,
}: {
  playerId: string;
  onClose: (outcome: { isSetUp: boolean }) => void;
}) {
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const [doneTitle, setDoneTitle] = useState("");
  const [error, setError] = useState("");
  const isSetUp = doneTitle !== "";

  async function add() {
    setError("");
    setIsAdding(true);
    const result = await addRememberedPasskey(playerId);
    setIsAdding(false);
    if (result.ok) setDoneTitle("You're all set");
    else if (result.isAlreadyAdded) {
      setDoneTitle("This device is already set up");
    } else setError(result.error);
  }

  function close() {
    onClose({ isSetUp });
    if (isSetUp) router.refresh();
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          signInSceneClassName,
          "fixed top-0 left-0 h-dvh max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none bg-background p-0 ring-0 sm:max-w-none data-open:zoom-in-100",
        )}
      >
        <SignInScene
          banner={
            <p className="font-brand text-5xl whitespace-nowrap [text-shadow:0_2px_12px_rgb(0_0_0_/_0.6)] min-[22.5rem]:text-6xl sm:text-8xl">
              {siteName}
            </p>
          }
        >
          {isSetUp ? (
            <Step
              key="done"
              title={doneTitle}
              description={
                <>
                  Next time, tap{" "}
                  <span className="font-semibold text-foreground">
                    Sign in with a passkey
                  </span>
                  .
                </>
              }
            >
              <Button size="2xl" onClick={close}>
                Continue
              </Button>
            </Step>
          ) : (
            <Step
              key="offer"
              title="Next time, sign in with your face or fingerprint"
              description="The code that unlocks this device works too. If it asks to save a passkey, say yes."
            >
              <FieldError
                className="text-center text-base"
                errors={error ? [{ message: error }] : []}
              />
              <Button size="2xl" disabled={isAdding} onClick={add}>
                <HugeiconsIcon
                  icon={FingerPrintIcon}
                  data-icon="inline-start"
                />
                {isAdding ? "Setting up..." : "Set it up"}
              </Button>
              <Button
                size="2xl"
                variant="outline"
                className="border-foreground/45 dark:border-foreground/45"
                onClick={close}
              >
                Not now
              </Button>
            </Step>
          )}
        </SignInScene>
      </DialogContent>
    </Dialog>
  );
}

function Step({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="flex flex-1 flex-col justify-between gap-8">
      <div className="flex flex-col gap-3 text-center">
        <DialogTitle
          ref={titleRef}
          tabIndex={-1}
          className="text-2xl leading-tight font-semibold text-balance outline-none"
        >
          {title}
        </DialogTitle>
        <DialogDescription className="text-lg text-balance">
          {description}
        </DialogDescription>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  );
}
