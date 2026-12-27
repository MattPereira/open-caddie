import Image from "next/image";
import { GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import type { CourseChoice } from "./course-option";

export function CourseOptions({
  courses,
  value,
  onSelect,
  className,
  listClassName,
}: {
  courses: CourseChoice[];
  value: string;
  onSelect: (course: CourseChoice) => void;
  className?: string;
  listClassName?: string;
}) {
  return (
    <Command
      defaultValue={value || undefined}
      className={cn(
        "min-h-0 outline-none **:data-[slot=input-group]:h-12! **:data-[slot=input-group]:border-input! **:data-[slot=input-group]:bg-transparent!",
        className,
      )}
    >
      <CommandInput
        aria-label="Search Courses"
        placeholder="Search Courses..."
        className="text-base placeholder:text-muted-foreground"
      />
      <CommandList className={cn("mt-1 min-h-0", listClassName)}>
        <CommandEmpty>No Courses match your search.</CommandEmpty>
        <CommandGroup>
          {courses.map((course) => (
            <CommandItem
              key={course.handle}
              value={course.handle}
              keywords={[course.name]}
              data-checked={course.handle === value}
              onSelect={() => onSelect(course)}
              className="min-h-16 gap-3 rounded-lg py-2 active:bg-muted pointer-coarse:not-active:data-selected:bg-transparent [&>svg]:size-6! [&>svg]:rounded-full [&>svg]:bg-primary [&>svg]:p-1 [&>svg]:text-primary-foreground!"
            >
              <CourseThumbnail imgUrl={course.imgUrl} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 text-base leading-snug font-medium">
                  {course.name}
                </span>
                <span className="text-sm text-muted-foreground tabular-nums group-data-selected/command-item:text-foreground">
                  {courseFacts(course)}
                </span>
                {course.handle === value ? (
                  <span className="sr-only">Current choice</span>
                ) : null}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}

function CourseThumbnail({ imgUrl }: { imgUrl: string | null }) {
  return (
    <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground pointer-fine:group-data-selected/command-item:bg-background">
      {imgUrl ? (
        <Image src={imgUrl} alt="" fill sizes="96px" className="object-cover" />
      ) : (
        <HugeiconsIcon icon={GolfHoleIcon} size={20} aria-hidden />
      )}
    </span>
  );
}

function courseFacts({ tees, rating, slope }: CourseChoice) {
  if (tees.length === 0) return "No tees yet";
  if (tees.length > 1) return `${tees.length} tees`;
  return `1 tee · ${Number(rating).toFixed(1)} / ${slope}`;
}
