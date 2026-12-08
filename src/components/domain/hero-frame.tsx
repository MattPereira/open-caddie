import type { ReactNode } from "react";

export function HeroFrame({
  media,
  children,
}: {
  media: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="relative aspect-21/9 w-full overflow-hidden rounded-xl bg-hero sm:aspect-3/1">
      {media}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/50 via-black/15 to-black/30"
      />
      {children}
    </div>
  );
}
