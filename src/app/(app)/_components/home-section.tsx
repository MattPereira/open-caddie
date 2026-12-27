import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export function HomeSection({
  title,
  headingLevel: Heading = "h2",
  link,
  children,
}: {
  title: string;
  headingLevel?: "h1" | "h2";
  link?: { href: string; text: string; label?: string };
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <Heading className="text-lg font-semibold">{title}</Heading>
        {link ? (
          <Link
            href={link.href}
            aria-label={link.label}
            className="relative flex shrink-0 items-center gap-0.5 rounded-sm text-sm text-muted-foreground transition-colors outline-none after:absolute after:-inset-x-2 after:-inset-y-3 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {link.text}
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              size={16}
              className="-mr-1"
              aria-hidden
            />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
