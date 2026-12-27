import type { ComponentProps } from "react";
import Link from "next/link";

import { CreateButton } from "./create-button";
import { PageHeading } from "./page-heading";

export function ListPageHeading({
  create,
  ...heading
}: Omit<ComponentProps<typeof PageHeading>, "action"> & {
  create: { noun: string; href: string } | null;
}) {
  return (
    <PageHeading
      {...heading}
      action={
        create ? (
          <CreateButton noun={create.noun} asChild>
            <Link href={create.href}>Create</Link>
          </CreateButton>
        ) : null
      }
    />
  );
}
