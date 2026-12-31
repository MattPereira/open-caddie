"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function ContinueButton() {
  const { pending } = useFormStatus();
  return (
    <Button size="2xl" type="submit" className="w-full" disabled={pending}>
      {pending ? <Spinner data-icon="inline-start" /> : null}
      Continue
    </Button>
  );
}
