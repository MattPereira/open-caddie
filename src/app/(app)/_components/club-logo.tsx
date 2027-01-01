import Image from "next/image";
import { HugeiconsIcon } from "@hugeicons/react";

import { appPageIcons } from "@/components/layout/app-nav-items";

export function ClubLogo({ logo }: { logo: string | null }) {
  return logo ? (
    <Image
      src={logo}
      alt=""
      width={64}
      height={64}
      className="mx-auto size-16 object-contain"
    />
  ) : (
    <div className="mx-auto flex size-16 items-center justify-center text-muted-foreground">
      <HugeiconsIcon icon={appPageIcons.clubs} size={40} aria-hidden />
    </div>
  );
}
