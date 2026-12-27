"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";

import type { CourseChoice } from "@/components/features/courses/course-option";
import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import { Form } from "@/components/ui/form";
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
}: {
  clubs: ClubOption[];
  courses: CourseChoice[];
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
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex w-full flex-col gap-5"
      >
        <TournamentFields
          clubs={clubs}
          courses={courses}
          seasonField={<NewSeasonField clubs={clubs} />}
        />
        <FormServerError />
        <FormPageActions
          submitLabel="Create"
          cancelHref="/tournaments"
          isPending={isPending}
        />
      </form>
    </Form>
  );
}
