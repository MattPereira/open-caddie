"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  teeLabel,
  type CourseOption,
} from "@/components/features/courses/course-option";
import { type PlayerCardPlayer } from "@/components/features/players/player-card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  SheetDeleteConfirm,
  SheetDiscardConfirm,
  SheetFooterActions,
} from "@/components/generic/sheet-actions";
import { matchFormatPolicy } from "@/modules/matches";
import { deleteMatch, updateMatch } from "@/app/(app)/matches/actions";
import { DatePickerField, toIsoDate } from "./date-picker-field";
import { MatchExistingTeams } from "./match-existing-teams";
import { matchFormatOptions } from "./match-format-options";
import {
  MatchPlayersField,
  type MatchPlayerOption,
} from "./match-players-field";
import { selectClass } from "./select-class";
import { assignToTeam, rosterFor } from "./team-assignment";
import {
  MatchFormSchema,
  type MatchFormat,
  type MatchFormValues,
} from "@/app/(app)/matches/schema";

const FOUR_BALL_POLICY = matchFormatPolicy("four_ball_match_play");

export type MatchSheetMatch = {
  id: number;
  date: Date;
  courseHandle: string | null;
  courseName: string | null;
  courseImgUrl: string | null;
  format: MatchFormat;
  roundCount: number;
  rounds: MatchSheetRound[];
  teams: MatchSheetTeam[];
};

export type MatchSheetRound = PlayerCardPlayer & {
  id: number;
  playerId: string;
  teeId: number;
};

type MatchSheetTeam = {
  id: number;
  name: string;
  rounds: { id: number; playerId: string }[];
};

type MatchSheetProps = {
  match: MatchSheetMatch;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courses: CourseOption[];
  players: MatchPlayerOption[];
};

function toFormValues(match: MatchSheetMatch): MatchFormValues {
  const defaultTeamOneRoundIds =
    match.teams[0]?.rounds.map((round) => round.id) ??
    (match.format === "four_ball_match_play" &&
    match.rounds.length === FOUR_BALL_POLICY.playerCount
      ? match.rounds
          .slice(0, FOUR_BALL_POLICY.teamSize)
          .map((round) => round.id)
      : []);
  const defaultTeamTwoRoundIds =
    match.teams[1]?.rounds.map((round) => round.id) ??
    (match.format === "four_ball_match_play" &&
    match.rounds.length === FOUR_BALL_POLICY.playerCount
      ? match.rounds
          .slice(FOUR_BALL_POLICY.teamSize, FOUR_BALL_POLICY.playerCount)
          .map((round) => round.id)
      : []);

  return {
    date: toIsoDate(match.date),
    courseHandle: match.courseHandle ?? "",
    format: match.format,
    teeId: match.rounds[0]?.teeId ?? 0,
    ...rosterFor(match.format, matchPlayerIds(match), {
      one: match.teams[0]?.rounds.map((round) => round.playerId) ?? [],
      two: match.teams[1]?.rounds.map((round) => round.playerId) ?? [],
    }),
    teamOneRoundIds: defaultTeamOneRoundIds,
    teamTwoRoundIds: defaultTeamTwoRoundIds,
  };
}

function matchPlayerIds(match: MatchSheetMatch) {
  return match.rounds.map((round) => round.playerId);
}

export function MatchSheet({
  open,
  onOpenChange,
  match,
  courses,
  players,
}: MatchSheetProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const form = useForm<MatchFormValues>({
    resolver: zodResolver(MatchFormSchema),
    defaultValues: toFormValues(match),
  });
  const serverError = form.formState.errors.root?.server?.message;
  const isDirty = form.formState.isDirty;
  const [
    selectedCourseHandle,
    selectedFormat,
    teamOneRoundIds,
    teamTwoRoundIds,
  ] = useWatch({
    control: form.control,
    name: ["courseHandle", "format", "teamOneRoundIds", "teamTwoRoundIds"],
  });
  const selectedCourse = courses.find(
    (course) => course.handle === selectedCourseHandle,
  );
  const existingPlayerIds = useMemo(
    () => new Set(matchPlayerIds(match)),
    [match],
  );
  const isFourBall = selectedFormat === "four_ball_match_play";
  const canFillFourBall =
    isFourBall && match.rounds.length < FOUR_BALL_POLICY.playerCount;
  const canAssignExistingTeams =
    isFourBall && match.rounds.length === FOUR_BALL_POLICY.playerCount;
  const formatLocked =
    match.roundCount > 0 && ![2, 3, 4].includes(match.roundCount);

  useEffect(() => {
    if (open) {
      form.reset(toFormValues(match));
    }
  }, [open, match, form]);

  const closeSheet = () => {
    form.clearErrors("root.server");
    setDeleteError(null);
    setConfirmingDelete(false);
    setConfirmingDiscard(false);
    onOpenChange(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setConfirmingDiscard(false);
      onOpenChange(true);
      return;
    }

    if (isDirty) {
      setConfirmingDiscard(true);
      setConfirmingDelete(false);
      return;
    }

    closeSheet();
  };

  const onDelete = () => {
    setDeleteError(null);
    startDeleteTransition(async () => {
      const result = await deleteMatch(match.id);
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setConfirmingDelete(false);
      closeSheet();
      router.replace("/matches");
    });
  };

  const onSubmit = (values: MatchFormValues) => {
    form.clearErrors("root.server");
    startTransition(async () => {
      const result = await updateMatch({ ...values, id: match.id });

      if (!result.ok) {
        form.setError("root.server", {
          type: "server",
          message: result.error,
        });
        return;
      }
      closeSheet();
    });
  };

  const setFormat = (format: MatchFormat) => {
    form.setValue("format", format, {
      shouldDirty: true,
      shouldValidate: false,
    });
    const roster = rosterFor(format, matchPlayerIds(match));
    form.setValue("playerIds", roster.playerIds, { shouldDirty: true });
    form.setValue("teamOnePlayerIds", roster.teamOnePlayerIds, {
      shouldDirty: true,
    });
    form.setValue("teamTwoPlayerIds", roster.teamTwoPlayerIds, {
      shouldDirty: true,
    });

    if (
      format === "four_ball_match_play" &&
      match.rounds.length === FOUR_BALL_POLICY.playerCount &&
      teamOneRoundIds.length === 0 &&
      teamTwoRoundIds.length === 0
    ) {
      form.setValue(
        "teamOneRoundIds",
        match.rounds
          .slice(0, FOUR_BALL_POLICY.teamSize)
          .map((round) => round.id),
        { shouldDirty: true, shouldValidate: false },
      );
      form.setValue(
        "teamTwoRoundIds",
        match.rounds
          .slice(FOUR_BALL_POLICY.teamSize, FOUR_BALL_POLICY.playerCount)
          .map((round) => round.id),
        { shouldDirty: true, shouldValidate: false },
      );
    }
  };

  const setRoundTeam = (roundId: number, team: 1 | 2) => {
    const next = assignToTeam(
      { one: teamOneRoundIds, two: teamTwoRoundIds },
      roundId,
      team,
    );
    if (!next) return;
    form.setValue("teamOneRoundIds", next.one, {
      shouldDirty: true,
      shouldValidate: false,
    });
    form.setValue("teamTwoRoundIds", next.two, {
      shouldDirty: true,
      shouldValidate: false,
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="flex h-dvh w-full flex-col gap-0 overflow-hidden sm:max-w-md">
        <SheetHeader className="shrink-0">
          <SheetTitle>Edit match</SheetTitle>
          <SheetDescription>Update this match&apos;s details.</SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              <div className="flex flex-col gap-4">
                {serverError ? (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {serverError}
                  </p>
                ) : null}

                <FormField
                  control={form.control}
                  name="format"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Format</FormLabel>
                      <FormControl>
                        <select
                          className={selectClass}
                          disabled={formatLocked}
                          value={field.value}
                          onBlur={field.onBlur}
                          ref={field.ref}
                          name={field.name}
                          onChange={(e) =>
                            setFormat(e.target.value as MatchFormat)
                          }
                        >
                          {matchFormatOptions.map(({ value, label }) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </FormControl>
                      {formatLocked ? (
                        <FormDescription>
                          Format can only be changed for 2-player, 3-player, or
                          4-player matches.
                        </FormDescription>
                      ) : null}
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Date</FormLabel>
                      <FormControl>
                        <DatePickerField
                          value={field.value}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="courseHandle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Course</FormLabel>
                      <FormControl>
                        <select
                          className={selectClass}
                          {...field}
                          onChange={(e) => {
                            field.onChange(e);
                            form.setValue("teeId", 0, {
                              shouldDirty: true,
                              shouldValidate: false,
                            });
                          }}
                        >
                          <option value="">Select a course...</option>
                          {courses.map((course) => (
                            <option key={course.handle} value={course.handle}>
                              {course.name}
                            </option>
                          ))}
                        </select>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {canFillFourBall ? (
                  <>
                    <FormField
                      control={form.control}
                      name="teeId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Tees</FormLabel>
                          <FormControl>
                            <select
                              className={selectClass}
                              disabled
                              value={field.value}
                              name={field.name}
                            >
                              <option value={0}>Select a tee...</option>
                              {selectedCourse?.tees.map((tee) => (
                                <option key={tee.id} value={tee.id}>
                                  {teeLabel(tee)}
                                </option>
                              ))}
                            </select>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <MatchPlayersField
                      players={players}
                      lockedPlayerIds={existingPlayerIds}
                    />
                  </>
                ) : null}

                {canAssignExistingTeams ? (
                  <MatchExistingTeams
                    rounds={match.rounds}
                    teamOneRoundIds={teamOneRoundIds}
                    teamTwoRoundIds={teamTwoRoundIds}
                    onSetRoundTeam={setRoundTeam}
                  />
                ) : isFourBall && !canFillFourBall ? (
                  <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Four-ball match play requires exactly 4 player rounds.
                  </p>
                ) : null}
              </div>
            </div>

            <SheetFooter className="shrink-0 border-t bg-popover">
              {confirmingDiscard ? (
                <SheetDiscardConfirm
                  isPending={isPending}
                  onKeepEditingAction={() => setConfirmingDiscard(false)}
                  onDiscardAction={() => {
                    form.reset(toFormValues(match));
                    closeSheet();
                  }}
                />
              ) : confirmingDelete ? (
                <SheetDeleteConfirm
                  title="Delete this match?"
                  description="This permanently deletes the match and its player rounds."
                  confirmLabel="Hold to delete match"
                  isDeleting={isDeleting}
                  error={deleteError}
                  onConfirmAction={onDelete}
                  onCancelAction={() => {
                    setConfirmingDelete(false);
                    setDeleteError(null);
                  }}
                />
              ) : (
                <SheetFooterActions
                  isPending={isPending}
                  saveLabel="Save"
                  savingLabel="Saving..."
                  onDeleteAction={() => {
                    setDeleteError(null);
                    setConfirmingDelete(true);
                  }}
                  deleteAriaLabel="Delete match"
                />
              )}
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
