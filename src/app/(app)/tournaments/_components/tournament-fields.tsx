import type { ReactNode } from "react";
import { useFormContext } from "react-hook-form";

import { CourseField } from "@/components/features/courses/course-field";
import type { CourseChoice } from "@/components/features/courses/course-option";
import { TeesField } from "@/components/features/courses/tees-field";
import { DateField } from "@/components/generic/date-field";
import { NativeSelect } from "@/components/generic/native-select";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import type { TournamentFormValues } from "../schema";

export type ClubOption = {
  handle: string;
  name: string;
  seasons: { id: number; number: number }[];
  currentSeasonId: number | null;
};

export function TournamentFields({
  clubs,
  courses,
  seasonField,
}: {
  clubs: ClubOption[];
  courses: CourseChoice[];
  seasonField: ReactNode;
}) {
  const { clearErrors, control, setValue } =
    useFormContext<TournamentFormValues>();

  return (
    <>
      <FormField
        control={control}
        name="clubHandle"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-base">Club</FormLabel>
            <FormControl>
              <NativeSelect
                {...field}
                className={field.value ? undefined : "text-muted-foreground"}
                onChange={(event) => {
                  field.onChange(event);
                  const club = clubs.find(
                    ({ handle }) => handle === event.target.value,
                  );
                  setValue("seasonId", club?.currentSeasonId ?? "", {
                    shouldDirty: true,
                  });
                  setValue("startNextSeason", false);
                  clearErrors("seasonId");
                }}
              >
                <option value="">Choose a Club</option>
                {clubs.map(({ handle, name }) => (
                  <option key={handle} value={handle}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {seasonField}
      <DateField />
      <CourseField courses={courses} />
      <TeesField courses={courses} />
    </>
  );
}
