"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";

import type { CourseChoice } from "@/components/features/courses/course-option";
import { FormPage } from "@/components/generic/form-page";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import {
  TournamentFields,
  type ClubOption,
} from "../../_components/tournament-fields";
import { createTournament } from "../../actions";
import { TournamentFormSchema, type TournamentFormValues } from "../../schema";
import { NewSeasonField } from "./new-season-field";

export function NewTournamentForm({
  clubs,
  courses,
  canCreateCourse,
}: {
  clubs: ClubOption[];
  courses: CourseChoice[];
  canCreateCourse: boolean;
}) {
  const router = useRouter();
  const onlyClub = clubs.length === 1 ? clubs[0] : undefined;
  const form = useForm<
    TournamentFormValues,
    unknown,
    z.output<typeof TournamentFormSchema>
  >({
    resolver: zodResolver(TournamentFormSchema),
    defaultValues: {
      clubHandle: onlyClub?.handle ?? "",
      seasonId: onlyClub?.currentSeasonId ?? "",
      startNextSeason: false,
      date: "",
      courseHandle: "",
      teeId: 0,
    },
  });

  const { isPending, run } = useFormSubmission(
    form,
    "We couldn't create your Tournament. Please try again.",
  );

  const submit = (values: z.output<typeof TournamentFormSchema>) =>
    run(async () => {
      const result = await createTournament(values);
      if (!result.ok) return result;
      router.replace(
        result.id == null ? "/tournaments" : `/tournaments/${result.id}`,
      );
    });

  return (
    <FormPage
      form={form}
      onSubmit={submit}
      submitLabel="Create"
      cancelHref="/tournaments"
      isPending={isPending}
    >
      <TournamentFields
        clubs={clubs}
        courses={courses}
        canCreateCourse={canCreateCourse}
        seasonField={<NewSeasonField clubs={clubs} />}
      />
    </FormPage>
  );
}
