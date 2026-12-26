"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { teeLabel } from "@/components/features/matches/course-option";
import { MatchFormatOptions } from "@/components/features/matches/match-format-options";
import {
  MatchPlayersField,
  type MatchPlayerOption,
} from "@/components/features/matches/match-players-field";
import { rosterFor } from "@/components/features/matches/team-assignment";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { createMatch } from "../../matches/actions";
import {
  MatchCreateSchema,
  MatchFormSchema,
  type MatchFormat,
  type MatchFormValues,
} from "../../matches/schema";
import { createCasualRound } from "../../rounds/actions";
import { CasualRoundSchema } from "../../rounds/schema";
import { CourseField, type CourseChoice } from "./course-field";
import { DateField } from "./date-field";
import { NativeSelect } from "./native-select";

type NewType = "match" | "round";

const TYPES: { value: NewType; title: string; description: string }[] = [
  { value: "match", title: "Match", description: "For 2 to 4 Players" },
  {
    value: "round",
    title: "Casual Round",
    description: "Just you",
  },
];

const SUBMIT_LABELS = { match: "Create Match", round: "Start Round" };

const RESOLVERS = {
  match: zodResolver(MatchCreateSchema),
  round: zodResolver(MatchFormSchema.extend(CasualRoundSchema.shape)),
};

export function NewForm({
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
  const [type, setType] = useState<NewType>("match");
  const [isPending, startTransition] = useTransition();
  const form = useForm<MatchFormValues>({
    resolver: RESOLVERS[type],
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
  const courseHandle = useWatch({
    control: form.control,
    name: "courseHandle",
  });
  const course = courses.find(({ handle }) => handle === courseHandle);
  const serverError = form.formState.errors.root?.server?.message;

  const changeType = (value: string) => {
    form.clearErrors();
    setType(value === "round" ? "round" : "match");
  };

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
        const result = await create(type, values);
        if (result.ok) {
          router.replace(result.href);
          return;
        }
        form.setError("root.server", { message: result.error });
      } catch (thrown) {
        unstable_rethrow(thrown);
        form.setError("root.server", {
          message: `We couldn't create your ${type === "match" ? "Match" : "Round"}. Please try again.`,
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
        <FieldSet>
          <FieldLegend variant="label" className="text-base!">
            Type
          </FieldLegend>
          <RadioGroup
            value={type}
            onValueChange={changeType}
            className="grid grid-cols-2 gap-2"
          >
            {TYPES.map(({ value, title, description }) => (
              <FieldLabel key={value} htmlFor={`new-${value}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle className="text-base">{title}</FieldTitle>
                    <FieldDescription>{description}</FieldDescription>
                  </FieldContent>
                  <RadioGroupItem
                    value={value}
                    id={`new-${value}`}
                    aria-label={title}
                    className="size-5"
                  />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </FieldSet>

        {type === "match" ? (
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
        ) : null}

        <DateField />
        <CourseField courses={courses} />

        <FormField
          control={form.control}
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
                  onChange={(event) =>
                    field.onChange(Number(event.target.value))
                  }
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

        {type === "match" ? (
          <MatchPlayersField players={players} legendClassName="text-base!" />
        ) : null}

        {serverError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {serverError}
          </p>
        ) : null}

        <div className="mt-1 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            size="xl"
            disabled={isPending}
            onClick={() => leave(router)}
          >
            Cancel
          </Button>
          <Button type="submit" size="xl" disabled={isPending}>
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            {SUBMIT_LABELS[type]}
          </Button>
        </div>
      </form>
    </Form>
  );
}

function teePlaceholder(course: CourseChoice | undefined) {
  if (!course) return "Choose a Course first";
  return course.tees.length === 0
    ? "This Course has no tees yet"
    : "Choose tees";
}

async function create(
  type: NewType,
  values: MatchFormValues,
): Promise<{ ok: true; href: string } | { ok: false; error: string }> {
  if (type === "match") {
    const result = await createMatch(values);
    if (!result.ok) return result;
    return {
      ok: true,
      href: result.id == null ? "/matches" : `/matches/${result.id}`,
    };
  }
  const { courseHandle, date, teeId } = values;
  const result = await createCasualRound({ courseHandle, date, teeId });
  if (!result.ok) return result;
  return { ok: true, href: `/rounds/${result.roundId}/play` };
}

function leave(router: ReturnType<typeof useRouter>) {
  if (window.navigation?.canGoBack) router.back();
  else router.push("/");
}
