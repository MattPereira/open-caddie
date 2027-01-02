import type { ReactNode } from "react";
import Image from "next/image";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { appPageIcons } from "@/components/layout/app-nav-items";

export function HomeCardHead({
  logo,
  fallbackIcon = appPageIcons.clubs,
  title,
  aside,
  children,
}: {
  logo: string | null;
  fallbackIcon?: IconSvgElement;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 bg-muted/50 p-3">
      {logo ? (
        <Image
          src={logo}
          alt=""
          width={64}
          height={64}
          className="mx-2.5 size-16 shrink-0 object-contain"
        />
      ) : (
        <div className="mx-2.5 flex size-16 shrink-0 items-center justify-center text-muted-foreground">
          <HugeiconsIcon icon={fallbackIcon} size={40} aria-hidden />
        </div>
      )}
      <div className="min-w-0 flex-1 text-sm text-muted-foreground">
        <p className="text-xl font-medium text-balance text-card-foreground">
          {title}
        </p>
        {children}
      </div>
      {aside}
    </div>
  );
}
