import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";

import { NativeSelect } from "@/components/generic/native-select";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { CourseFieldValues } from "./course-field";
import { teeLabel, type CourseOption } from "./course-option";

export function TeesField({ courses }: { courses: CourseOption[] }) {
  const { control } = useFormContext<CourseFieldValues>();
  const [courseHandle, teeId] = useWatch({
    control,
    name: ["courseHandle", "teeId"],
  });
  const [lastCourseWithTee, setLastCourseWithTee] = useState("");
  if (teeId !== 0 && lastCourseWithTee !== courseHandle) {
    setLastCourseWithTee(courseHandle);
  }
  const course = courses.find(({ handle }) => handle === courseHandle);

  const wasCleared =
    teeId === 0 &&
    lastCourseWithTee !== "" &&
    lastCourseWithTee !== courseHandle &&
    !!course?.tees.length;

  return (
    <FormField
      control={control}
      name="teeId"
      render={({ field, fieldState }) => (
        <FormItem>
          <FormLabel className={cn("text-base", !course && "text-foreground")}>
            Tees
          </FormLabel>
          <div>
            <FormControl aria-invalid={!!course && fieldState.invalid}>
              <NativeSelect
                {...field}
                disabled={!course || course.tees.length === 0}
                className={
                  field.value === 0 ? "text-muted-foreground" : undefined
                }
                onChange={(event) => field.onChange(Number(event.target.value))}
              >
                <option value={0}>{teePlaceholder(course)}</option>
                {course?.tees.map((tee) => (
                  <option key={tee.id} value={tee.id}>
                    {teeLabel(tee)}
                  </option>
                ))}
              </NativeSelect>
            </FormControl>
            <output className="block text-sm text-muted-foreground not-empty:pt-2">
              {wasCleared
                ? `Tees cleared. Choose tees for ${course.name}.`
                : null}
            </output>
          </div>
          {course ? <FormMessage /> : null}
        </FormItem>
      )}
    />
  );
}

function teePlaceholder(course: CourseOption | undefined) {
  if (!course) return "Choose a Course first";
  return course.tees.length === 0
    ? "This Course has no tees yet"
    : "Choose tees";
}
