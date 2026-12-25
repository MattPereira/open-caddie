import type { ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

export function OfferRow({
  label,
  icon,
  text,
  action,
  children,
}: {
  label: string;
  icon: IconSvgElement;
  text: string;
  action: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="flex items-center gap-3 rounded-xl border bg-card p-3"
    >
      <HugeiconsIcon icon={icon} className="size-8 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 text-base font-medium text-balance">
        {text}
      </p>
      {action}
      {children}
    </section>
  );
}
