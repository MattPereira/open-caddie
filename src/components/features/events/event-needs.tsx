import Link from "next/link";

import { Button } from "@/components/ui/button";

const NEW_PAGES = { Course: "/courses/new", Club: "/clubs/new" };

export function EventNeeds({
  event,
  needs,
  canCreate,
}: {
  event: "Match" | "Tournament";
  needs: keyof typeof NEW_PAGES;
  canCreate: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground">
        A {event} needs a {needs}, and there are none yet.
        {canCreate ? null : " Ask a Platform Admin to add one."}
      </p>
      {canCreate ? (
        <Button asChild size="xl">
          <Link href={NEW_PAGES[needs]}>New {needs}</Link>
        </Button>
      ) : null}
    </div>
  );
}
