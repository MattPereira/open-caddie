"use client";

import { useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";

import type { CourseChoice } from "@/components/features/courses/course-option";
import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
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
  const [isPending, startTransition] = useTransition();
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

  const submit = (values: z.output<typeof TournamentFormSchema>) => {
    startTransition(async () => {
      try {
        const result = await createTournament(values);
        if (result.ok) {
          router.replace(
            result.id == null ? "/tournaments" : `/tournaments/${result.id}`,
          );
          return;
        }
        form.setError("root.server", { message: result.error });
      } catch (thrown) {
        unstable_rethrow(thrown);
        form.setError("root.server", {
          message: "We couldn't create your Tournament. Please try again.",
        });
      }
    });
  };

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex w-full max-w-xl flex-col gap-5"
      >
        <TournamentFields
          clubs={clubs}
          courses={courses}
          seasonField={<NewSeasonField clubs={clubs} />}
        />
        <FormServerError />
        <FormPageActions
          submitLabel="Create Tournament"
          cancelHref="/tournaments"
          isPending={isPending}
        />
      </form>
    </Form>
  );
}
