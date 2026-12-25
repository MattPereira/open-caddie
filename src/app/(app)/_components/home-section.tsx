import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export function HomeSection({
  title,
  description,
  href,
  action,
  children,
}: {
  title: string;
  description?: string;
  href: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="flex h-11 items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-lg font-semibold">{title}</h2>
        <div className="flex shrink-0 items-center">
          <Link
            href={href}
            aria-label={`See all, ${title}`}
            className="flex h-11 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            See all
            <HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden />
          </Link>
          {action}
        </div>
      </div>
      {description ? (
        <p className="-mt-1.5 mb-3 text-sm text-muted-foreground">
          {description}
        </p>
      ) : null}
      {children}
    </section>
  );
}

export function HomeRows({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      {children}
    </div>
  );
}
