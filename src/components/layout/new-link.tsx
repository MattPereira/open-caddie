"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";

export function NewLink() {
  const isCurrent = usePathname() === "/new";

  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="-mr-1.5 size-11 justify-self-end aria-[current=page]:bg-muted"
    >
      <Link
        href="/new"
        aria-label="New"
        aria-current={isCurrent ? "page" : undefined}
      >
        <HugeiconsIcon icon={Add01Icon} className="size-6" aria-hidden />
      </Link>
    </Button>
  );
}
