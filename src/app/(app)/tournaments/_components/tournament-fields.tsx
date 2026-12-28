import type { ReactNode } from "react";
import { useFormContext } from "react-hook-form";

import { CourseField } from "@/components/features/courses/course-field";
import type { CourseChoice } from "@/components/features/courses/course-option";
import { TeesField } from "@/components/features/courses/tees-field";
import { DateField } from "@/components/generic/date-field";
import { OptionSelect } from "@/components/generic/option-select";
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
  canCreateCourse,
  seasonField,
}: {
  clubs: ClubOption[];
  courses: CourseChoice[];
  canCreateCourse: boolean;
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
              <OptionSelect
                {...field}
                placeholder="Choose a Club"
                options={clubs.map(({ handle, name }) => ({
                  value: handle,
                  label: name,
                }))}
                onChange={(clubHandle) => {
                  field.onChange(clubHandle);
                  const club = clubs.find(
                    ({ handle }) => handle === clubHandle,
                  );
                  setValue("seasonId", club?.currentSeasonId ?? "", {
                    shouldDirty: true,
                  });
                  setValue("startNextSeason", false);
                  clearErrors("seasonId");
                }}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {seasonField}
      <DateField />
      <CourseField courses={courses} canCreate={canCreateCourse} />
      <TeesField courses={courses} />
    </>
  );
}
