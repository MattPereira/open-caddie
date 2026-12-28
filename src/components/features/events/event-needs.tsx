import Link from "next/link";

import { Button } from "@/components/ui/button";

const NEW_PAGES = { Course: "/courses/new", Club: "/clubs/new" };

export function EventNeeds({
  event,
  needs,
}: {
  event: "Match" | "Tournament";
  needs: keyof typeof NEW_PAGES;
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-muted-foreground">
        A {event} needs a {needs}, and there are none yet.
      </p>
      <Button asChild size="xl">
        <Link href={NEW_PAGES[needs]}>New {needs}</Link>
      </Button>
    </div>
  );
}
