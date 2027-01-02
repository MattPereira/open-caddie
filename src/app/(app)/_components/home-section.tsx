import type { ReactNode } from "react";

export function HomeSection({
  title,
  headingLevel: Heading = "h2",
  children,
}: {
  title: string;
  headingLevel?: "h1" | "h2";
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <Heading className="text-lg font-semibold">{title}</Heading>
      {children}
    </section>
  );
}
