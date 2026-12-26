import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  CourseCard,
  type CourseCardCourse,
} from "@/components/features/courses/course-card";
import type { CourseOption } from "@/components/features/matches/course-option";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { MatchFormValues } from "../../matches/schema";

export type CourseChoice = CourseOption & CourseCardCourse;

export function CourseField({ courses }: { courses: CourseChoice[] }) {
  const { control, setValue } = useFormContext<MatchFormValues>();
  const [open, setOpen] = useState(false);

  return (
    <FormField
      control={control}
      name="courseHandle"
      render={({ field }) => {
        const selected = courses.find(({ handle }) => handle === field.value);
        return (
          <FormItem>
            <FormLabel className="text-base">Course</FormLabel>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <FormControl>
                  <Button
                    ref={field.ref}
                    type="button"
                    variant="outline"
                    size="xl"
                    className={cn(
                      "w-full justify-between font-normal",
                      !selected && "text-muted-foreground",
                    )}
                  >
                    <span className="truncate">
                      {selected?.name ?? "Choose a Course"}
                    </span>
                    <HugeiconsIcon
                      icon={ArrowDown01Icon}
                      data-icon="inline-end"
                    />
                  </Button>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent
                className="w-(--radix-popover-trigger-width) p-0"
                align="start"
              >
                <Command>
                  <CommandInput
                    aria-label="Search Courses"
                    placeholder="Search Courses..."
                    className="text-base"
                  />
                  <CommandList>
                    <CommandEmpty>No Courses match your search.</CommandEmpty>
                    <CommandGroup>
                      {courses.map((course) => (
                        <CommandItem
                          key={course.handle}
                          value={course.handle}
                          keywords={[course.name]}
                          data-checked={course.handle === field.value}
                          onSelect={() => {
                            if (course.handle !== field.value) {
                              field.onChange(course.handle);
                              setValue("teeId", 0, { shouldDirty: true });
                            }
                            setOpen(false);
                          }}
                          className="w-full p-0 [&>svg:last-child]:hidden"
                        >
                          <div className="w-full">
                            <CourseCard course={course} />
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}
