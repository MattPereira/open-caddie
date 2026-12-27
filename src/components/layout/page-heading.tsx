import type { ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { Badge } from "@/components/ui/badge";

type PageHeadingProps = {
  children: ReactNode;
  icon?: IconSvgElement;
  description?: string;
  count?: number;
  action?: ReactNode;
};

export function PageHeading({
  children,
  icon,
  description,
  count,
  action,
}: PageHeadingProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-normal">
            {icon ? <HugeiconsIcon icon={icon} size={26} aria-hidden /> : null}
            <span>{children}</span>
          </h1>
          {count ? <Badge variant="secondary">{count}</Badge> : null}
        </div>
        {action}
      </div>
      {description ? (
        <p className="max-w-2xl text-base text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
