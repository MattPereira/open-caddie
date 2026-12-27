"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { CourseChoice } from "@/components/features/courses/course-option";
import { FormServerError } from "@/components/generic/form-server-error";
import { SheetDeleteConfirm } from "@/components/generic/sheet-actions";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { toIsoDate } from "@/lib/dates";
import {
  TournamentFields,
  type ClubOption,
} from "../../../_components/tournament-fields";
import { deleteTournament, updateTournament } from "../../../actions";
import {
  TournamentUpdateSchema,
  type TournamentFormValues,
} from "../../../schema";
import { SeasonField } from "./season-field";

const EditTournamentSchema = TournamentUpdateSchema.omit({ id: true });

export function EditTournamentForm({
  tournament,
  clubs,
  courses,
  canCreateCourse,
}: {
  tournament: {
    id: number;
    clubHandle: string;
    date: Date;
    seasonId: number;
    courseHandle: string | null;
    teeId: number | null;
  };
  clubs: ClubOption[];
  courses: CourseChoice[];
  canCreateCourse: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const form = useForm<
    TournamentFormValues,
    unknown,
    z.output<typeof EditTournamentSchema>
  >({
    resolver: zodResolver(EditTournamentSchema),
    defaultValues: {
      clubHandle: tournament.clubHandle,
      date: toIsoDate(tournament.date),
      seasonId: tournament.seasonId,
      startNextSeason: false,
      courseHandle: tournament.courseHandle ?? "",
      teeId: tournament.teeId ?? 0,
    },
  });

  const submit = (values: z.output<typeof EditTournamentSchema>) => {
    form.clearErrors("root.server");
    startTransition(async () => {
      const result = await updateTournament({ ...values, id: tournament.id });
      if (!result.ok) {
        form.setError("root.server", { message: result.error });
        return;
      }
      form.reset(values);
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <Form {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(submit)}
          className="flex w-full max-w-xl flex-col gap-5"
        >
          <TournamentFields
            clubs={clubs}
            courses={courses}
            canCreateCourse={canCreateCourse}
            seasonField={<SeasonField clubs={clubs} />}
          />
          <FormServerError />
          <Button
            type="submit"
            size="xl"
            className="mt-1 w-full sm:w-32 sm:self-end"
            disabled={isPending || !form.formState.isDirty}
          >
            {isPending ? "Saving…" : "Save"}
          </Button>
        </form>
      </Form>
      <DeleteTournament tournamentId={tournament.id} isSaving={isPending} />
    </div>
  );
}

function DeleteTournament({
  tournamentId,
  isSaving,
}: {
  tournamentId: number;
  isSaving: boolean;
}) {
  const router = useRouter();
  const [isDeleting, startTransition] = useTransition();
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirmDelete = () => {
    setError(null);
    startTransition(async () => {
      const result = await deleteTournament(tournamentId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setIsConfirming(false);
      router.push("/tournaments");
    });
  };

  return (
    <div className="flex max-w-xl flex-col gap-3 rounded-xl border border-destructive/30 px-4 py-4">
      {isConfirming ? (
        <SheetDeleteConfirm
          title="Delete this tournament?"
          description="This permanently deletes the tournament."
          confirmLabel="Hold to delete tournament"
          isDeleting={isDeleting}
          error={error}
          onConfirmAction={confirmDelete}
          onCancelAction={() => {
            setIsConfirming(false);
            setError(null);
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium">Delete tournament</p>
            <p className="text-sm text-muted-foreground">
              Permanently removes this tournament.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={isSaving}
            onClick={() => {
              setError(null);
              setIsConfirming(true);
            }}
          >
            <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
            Delete
          </Button>
        </div>
      )}
    </div>
  );
}
