"use client";

import { useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { CourseField } from "@/components/features/courses/course-field";
import type { CourseChoice } from "@/components/features/courses/course-option";
import { TeesField } from "@/components/features/courses/tees-field";
import { DateField } from "@/components/generic/date-field";
import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
import { NativeSelect } from "@/components/generic/native-select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { MatchFormatOptions } from "../../_components/match-format-options";
import {
  MatchPlayersField,
  type MatchPlayerOption,
} from "../../_components/match-players-field";
import { rosterFor } from "../../_components/team-assignment";
import { createMatch } from "../../actions";
import {
  MatchCreateSchema,
  type MatchFormat,
  type MatchFormValues,
} from "../../schema";

export function NewMatchForm({
  today,
  viewerId,
  players,
  courses,
}: {
  today: string;
  viewerId: string | null;
  players: MatchPlayerOption[];
  courses: CourseChoice[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const form = useForm<MatchFormValues>({
    resolver: zodResolver(MatchCreateSchema),
    defaultValues: {
      date: today,
      courseHandle: "",
      teeId: 0,
      format: "singles_match_play",
      ...rosterFor("singles_match_play", viewerId ? [viewerId] : []),
      teamOneRoundIds: [],
      teamTwoRoundIds: [],
    },
  });

  const changeFormat = (format: MatchFormat) => {
    const roster = rosterFor(format, form.getValues("playerIds"));
    form.clearErrors("playerIds");
    form.setValue("format", format);
    form.setValue("playerIds", roster.playerIds);
    form.setValue("teamOnePlayerIds", roster.teamOnePlayerIds);
    form.setValue("teamTwoPlayerIds", roster.teamTwoPlayerIds);
  };

  const submit = (values: MatchFormValues) => {
    startTransition(async () => {
      try {
        const result = await createMatch(values);
        if (result.ok) {
          router.replace(
            result.id == null ? "/matches" : `/matches/${result.id}`,
          );
          return;
        }
        form.setError("root.server", { message: result.error });
      } catch (thrown) {
        unstable_rethrow(thrown);
        form.setError("root.server", {
          message: "We couldn't create your Match. Please try again.",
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
        <FormField
          control={form.control}
          name="format"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-base">Format</FormLabel>
              <FormControl>
                <NativeSelect
                  {...field}
                  onChange={(event) =>
                    changeFormat(event.target.value as MatchFormat)
                  }
                >
                  <MatchFormatOptions />
                </NativeSelect>
              </FormControl>
            </FormItem>
          )}
        />
        <DateField />
        <CourseField courses={courses} />
        <TeesField courses={courses} />
        <MatchPlayersField players={players} legendClassName="text-base!" />
        <FormServerError />
        <FormPageActions
          submitLabel="Create Match"
          cancelHref="/matches"
          isPending={isPending}
        />
      </form>
    </Form>
  );
}
