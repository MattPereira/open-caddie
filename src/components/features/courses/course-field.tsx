import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { ArrowDown01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import type { CourseChoice } from "./course-option";
import { CourseOptions } from "./course-options";

export type CourseFieldValues = { courseHandle: string; teeId: number };

export function CourseField({
  courses,
  canCreate,
}: {
  courses: CourseChoice[];
  canCreate: boolean;
}) {
  const { clearErrors, control, setValue } =
    useFormContext<CourseFieldValues>();
  const [open, setOpen] = useState(false);
  const isMobile = useIsMobile();

  return (
    <FormField
      control={control}
      name="courseHandle"
      render={({ field }) => {
        const selected = courses.find(({ handle }) => handle === field.value);

        const choose = ({ handle, tees }: CourseChoice) => {
          if (handle !== field.value) {
            const onlyTee = tees.length === 1 ? tees[0] : undefined;
            field.onChange(handle);
            setValue("teeId", onlyTee?.id ?? 0, { shouldDirty: true });
            if (onlyTee) clearErrors("teeId");
          }
          setOpen(false);
        };

        const trigger = (
          <FormControl>
            <Button
              ref={field.ref}
              aria-label={selected ? `Course, ${selected.name}` : undefined}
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
              <HugeiconsIcon icon={ArrowDown01Icon} data-icon="inline-end" />
            </Button>
          </FormControl>
        );

        return (
          <FormItem>
            <FormLabel className="text-base">Course</FormLabel>
            {isMobile ? (
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>{trigger}</SheetTrigger>
                <SheetContent
                  side="bottom"
                  showCloseButton={false}
                  aria-describedby={undefined}
                  onOpenAutoFocus={focusListInsteadOfSearch}
                  className="gap-0 data-[side=bottom]:h-dvh data-[side=bottom]:border-t-0"
                >
                  <div className="flex shrink-0 items-center justify-between pt-2 pr-1 pl-4">
                    <SheetTitle className="text-lg font-semibold">
                      Choose a Course
                    </SheetTitle>
                    <SheetClose asChild>
                      <Button variant="ghost" size="icon-xl" aria-label="Close">
                        <HugeiconsIcon icon={Cancel01Icon} />
                      </Button>
                    </SheetClose>
                  </div>
                  <CourseOptions
                    courses={courses}
                    value={field.value}
                    onSelect={choose}
                    canCreate={canCreate}
                    className="flex-1 rounded-none! px-2"
                    listClassName="max-h-none flex-1 overscroll-contain pb-6"
                  />
                </SheetContent>
              </Sheet>
            ) : (
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>{trigger}</PopoverTrigger>
                <PopoverContent
                  aria-label="Choose a Course"
                  align="start"
                  collisionPadding={16}
                  className="max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) p-0"
                >
                  <CourseOptions
                    courses={courses}
                    value={field.value}
                    onSelect={choose}
                    canCreate={canCreate}
                    listClassName="max-h-96"
                  />
                </PopoverContent>
              </Popover>
            )}
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

function focusListInsteadOfSearch(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement)
    .querySelector<HTMLElement>("[data-slot=command]")
    ?.focus();
}
