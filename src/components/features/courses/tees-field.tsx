import { useFormContext, useWatch } from "react-hook-form";

import { NativeSelect } from "@/components/generic/native-select";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { CourseFieldValues } from "./course-field";
import { teeLabel, type CourseOption } from "./course-option";

export function TeesField({ courses }: { courses: CourseOption[] }) {
  const { control } = useFormContext<CourseFieldValues>();
  const courseHandle = useWatch({ control, name: "courseHandle" });
  const course = courses.find(({ handle }) => handle === courseHandle);

  return (
    <FormField
      control={control}
      name="teeId"
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-base">Tees</FormLabel>
          <FormControl>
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
          <FormMessage />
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
