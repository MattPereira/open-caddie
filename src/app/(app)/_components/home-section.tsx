import type { ReactNode } from "react";

export function HomeSection({
  title,
  headingLevel: Heading = "h2",
  note,
  children,
}: {
  title: string;
  headingLevel?: "h1" | "h2";
  note?: string | null;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <Heading className="text-lg font-semibold">
        {title}
        {note ? (
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {note}
          </span>
        ) : null}
      </Heading>
      {children}
    </section>
  );
}
