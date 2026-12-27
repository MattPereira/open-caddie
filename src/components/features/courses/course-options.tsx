import { useRef, useState, type KeyboardEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { Cancel01Icon, GolfHoleIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useRefreshOnReturn } from "@/hooks/use-refresh-on-return";
import { cn } from "@/lib/utils";
import type { CourseChoice } from "./course-option";

export function CourseOptions({
  courses,
  value,
  onSelect,
  canCreate,
  className,
  listClassName,
}: {
  courses: CourseChoice[];
  value: string;
  onSelect: (course: CourseChoice) => void;
  canCreate: boolean;
  className?: string;
  listClassName?: string;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const clearSearch = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <Command
      defaultValue={value || undefined}
      filter={matchesEveryWord}
      className={cn(
        "min-h-0 outline-none **:data-[slot=input-group]:h-12! **:data-[slot=input-group]:border-input! **:data-[slot=input-group]:bg-transparent!",
        className,
      )}
    >
      <div className="relative">
        <CommandInput
          ref={inputRef}
          value={query}
          onValueChange={setQuery}
          aria-label="Search Courses"
          placeholder="Search Courses..."
          className="pr-10 text-base placeholder:text-muted-foreground"
        />
        {query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xl"
            aria-label="Clear search"
            className="absolute right-1 bottom-0 text-muted-foreground"
            onKeyDown={keepEnterFromChoosingACourse}
            onClick={clearSearch}
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        ) : null}
      </div>
      <CommandList className={cn("mt-1 min-h-0", listClassName)}>
        <CommandEmpty>
          <NoMatches
            query={query}
            canCreate={canCreate}
            onClear={clearSearch}
          />
        </CommandEmpty>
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

function NoMatches({
  query,
  canCreate,
  onClear,
}: {
  query: string;
  canCreate: boolean;
  onClear: () => void;
}) {
  const refreshOnReturn = useRefreshOnReturn();

  return (
    <div className="flex flex-col items-center gap-4 px-4">
      <p className="max-w-full text-base wrap-anywhere text-muted-foreground">
        No Courses match &ldquo;{query}&rdquo;.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="xl"
          onKeyDown={keepEnterFromChoosingACourse}
          onClick={onClear}
        >
          Clear search
        </Button>
        {canCreate ? (
          <Button asChild size="xl">
            <Link
              href="/courses/new"
              target="_blank"
              rel="noopener"
              onKeyDown={keepEnterFromChoosingACourse}
              onClick={refreshOnReturn}
            >
              New Course
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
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

function matchesEveryWord(handle: string, query: string, names: string[] = []) {
  const text = [...names, handle].join(" ").toLowerCase();
  const words = query.toLowerCase().split(/\s+/);
  return words.every((word) => text.includes(word)) ? 1 : 0;
}

function keepEnterFromChoosingACourse(event: KeyboardEvent) {
  if (event.key === "Enter") event.stopPropagation();
}
