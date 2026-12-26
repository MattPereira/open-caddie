import type { ComponentProps } from "react";
import Link from "next/link";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { PageHeading } from "./page-heading";

export function ListPageHeading({
  create,
  ...heading
}: ComponentProps<typeof PageHeading> & {
  create: { label: string; href: string } | null;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <PageHeading {...heading} />
      {create ? (
        <Button asChild size="xl">
          <Link href={create.href}>
            <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
            {create.label}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
