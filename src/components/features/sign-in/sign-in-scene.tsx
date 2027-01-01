import Image from "next/image";
import type { ReactNode } from "react";

export const signInSceneClassName =
  "relative isolate flex flex-1 flex-col sm:items-center sm:justify-center sm:gap-8 sm:p-8";

export const signInWordmarkClassName =
  "font-brand text-5xl whitespace-nowrap [text-shadow:0_2px_12px_rgb(0_0_0_/_0.6)] min-[22.5rem]:text-6xl sm:text-8xl";

export function SignInScene({
  banner,
  children,
}: {
  banner: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="fixed inset-x-0 top-0 -z-10 h-[56svh] overflow-hidden bg-hero sm:h-full">
        <Image
          src="/poipu-bay.jpg"
          alt=""
          fill
          sizes="(min-width: 640px) max(100vw, 189vh), 106vh"
          priority
          className="object-cover object-[35%_100%] sm:scale-105 sm:object-center sm:blur-[3px]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-linear-to-b from-black/50 via-black/15 to-black/30"
        />
      </div>
      <div className="flex min-h-52 flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-white sm:min-h-0 sm:flex-none sm:p-0">
        {banner}
      </div>
      <div className="flex min-h-[48svh] w-full flex-col rounded-t-3xl bg-background px-6 pt-8 pb-10 sm:min-h-0 sm:max-w-md sm:rounded-2xl sm:p-8">
        {children}
      </div>
    </>
  );
}
