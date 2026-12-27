import type { ReactNode } from "react";
import Link from "next/link";

export function HomeCard({
  href,
  hero,
  children,
  action,
}: {
  href: string;
  hero: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      <Link
        href={href}
        className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        {hero}
      </Link>
      {children}
      {action ? <div className="flex flex-col p-3 sm:p-4">{action}</div> : null}
    </div>
  );
}
