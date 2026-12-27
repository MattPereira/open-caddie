import Image from "next/image";
import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { formatDate } from "@/lib/dates";

import { HeroFrame } from "./hero-frame";

export function CourseHero({
  courseName,
  courseImgUrl,
  date,
  clubName,
  showLabel = false,
  className,
}: {
  courseName: string | null;
  courseImgUrl: string | null;
  date?: Date | string | null;
  clubName?: string;
  showLabel?: boolean;
  className?: string;
}) {
  const showText = showLabel || date != null;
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
        <>
          {courseName ? (
            <p className="absolute bottom-0 left-0 p-4 text-xl font-medium text-white text-shadow-lg sm:p-5 sm:text-4xl">
              {courseName}
            </p>
          ) : null}
          {clubName ? (
            <p className="absolute top-0 left-0 max-w-3/4 truncate p-4 text-sm font-medium text-white text-shadow-lg sm:p-5 sm:text-base">
              {clubName}
            </p>
          ) : null}
          {formattedDate ? (
            <p className="absolute top-0 right-0 p-4 text-sm font-medium text-white text-shadow-lg sm:p-5 sm:text-base">
              {formattedDate}
            </p>
          ) : null}
        </>
      ) : null}
    </HeroFrame>
  );
}
