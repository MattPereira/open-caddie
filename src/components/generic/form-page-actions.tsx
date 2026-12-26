"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function FormPageActions({
  submitLabel,
  cancelHref,
  isPending,
}: {
  submitLabel: string;
  cancelHref: string;
  isPending: boolean;
}) {
  const router = useRouter();

  const cancel = () => {
    if (window.navigation?.canGoBack) router.back();
    else router.push(cancelHref);
  };

  return (
    <div className="mt-1 grid grid-cols-2 gap-2">
      <Button
        type="button"
        variant="secondary"
        size="xl"
        disabled={isPending}
        onClick={cancel}
      >
        Cancel
      </Button>
      <Button type="submit" size="xl" disabled={isPending}>
        {isPending ? <Spinner data-icon="inline-start" /> : null}
        {submitLabel}
      </Button>
    </div>
  );
}
