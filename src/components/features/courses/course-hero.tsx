import type { ReactNode } from "react";
import Image from "next/image";
import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { formatDate } from "@/lib/dates";

import { HeroFrame } from "./hero-frame";

export function CourseHero({
  courseName,
  courseImgUrl,
  date,
  overline,
  showLabel = false,
  className,
}: {
  courseName: string | null;
  courseImgUrl: string | null;
  date?: Date | string | null;
  overline?: ReactNode;
  showLabel?: boolean;
  className?: string;
}) {
  const showText = showLabel || date != null || overline != null;
  const formattedDate = date ? formatDate(date, "shorter") : null;

  return (
    <HeroFrame
      className={className}
      media={
        courseImgUrl ? (
          <Image
            src={courseImgUrl}
            alt={courseName ?? "Course"}
            fill
            sizes="100vw"
            priority
            className="object-cover object-bottom"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/50">
            <HugeiconsIcon icon={GolfHoleIcon} size={48} aria-hidden />
          </div>
        )
      }
    >
      {showText ? (
        <div className="absolute inset-0 flex flex-col justify-between gap-2 p-4 font-medium text-white text-shadow-lg sm:p-5">
          <div className="flex items-baseline gap-4 text-sm sm:text-base">
            {overline ? (
              <p className="min-w-0 flex-1 truncate">{overline}</p>
            ) : null}
            {formattedDate ? (
              <p className="ml-auto shrink-0">{formattedDate}</p>
            ) : null}
          </div>
          {courseName ? (
            <p className="line-clamp-2 text-xl sm:text-4xl">{courseName}</p>
          ) : null}
        </div>
      ) : null}
    </HeroFrame>
  );
}
