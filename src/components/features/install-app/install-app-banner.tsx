"use client";

import {
  Download01Icon,
  PlusSignIcon,
  SquareArrowUp02Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { OfferRow } from "@/components/generic/offer-row";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";

import { useInstallBanner } from "./use-install-banner";

const IOS_STEPS = [
  { icon: SquareArrowUp02Icon, text: "Tap Share in the browser toolbar" },
  { icon: PlusSignIcon, text: "Choose Add to Home Screen" },
  { icon: Tick02Icon, text: "Tap Add, top right" },
];

export function InstallAppBanner() {
  const { mode, install, dismiss } = useInstallBanner();

  if (mode === "hidden") return null;

  return (
    <OfferRow
      label="Install mobile app"
      icon={Download01Icon}
      text="Install the app for full screen and offline mode"
      action={
        mode === "prompt" ? (
          <Button
            size="xl"

            className="min-w-24"
            onClick={install}
          >
            Install
          </Button>
        ) : (
          <Popover>
            <PopoverTrigger asChild>
              <Button size="xl" className="min-w-24">
                Install
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="flex flex-col gap-3">
              <PopoverHeader>
                <PopoverTitle>Add to Home Screen</PopoverTitle>
              </PopoverHeader>
              <ol className="flex flex-col gap-3">
                {IOS_STEPS.map((step, index) => (
                  <li key={step.text} className="flex items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <HugeiconsIcon icon={step.icon} className="size-5" />
                    </span>
                    <span className="text-sm">
                      <span className="mr-1 font-semibold">{index + 1}.</span>
                      {step.text}
                    </span>
                  </li>
                ))}
              </ol>
              <Button variant="ghost" size="sm" onClick={dismiss}>
                Already installed
              </Button>
            </PopoverContent>
          </Popover>
        )
      }
    />
  );
}
