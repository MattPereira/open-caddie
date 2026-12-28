"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { ImageUploadField } from "@/components/generic/image-upload-field";
import {
  IMAGE_UPLOAD_URL,
  IMAGE_UPLOAD_LIMITS,
  SCORECARD_IMAGE_UPLOAD_LIMITS,
} from "@/lib/images/upload-limits";
import { Input } from "@/components/ui/input";
import {
  startExistingCourseScorecardImport,
  deleteCourse,
  updateCourse,
} from "../actions";
import {
  CourseFormSchema,
  type CourseFormValues,
  type TeeFormValues,
} from "../schema";
import type { CourseForEdit } from "@/modules/courses/server";
import { toFormValues } from "./course-form-values";
import { ScorecardTable } from "./course-scorecard-table";
import { TeeEditCard } from "./tee-edit-card";

type CourseFormProps = {
  course: CourseForEdit;
  canDelete: boolean;
};

export function CourseForm({ course, canDelete }: CourseFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedTeeIndex, setSelectedTeeIndex] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(CourseFormSchema),
    defaultValues: toFormValues(course),
  });
  const serverError = form.formState.errors.root?.server?.message;
  const teesError = form.formState.errors.tees?.root?.message;
  const watchedTees = useWatch({
    control: form.control,
    name: "tees",
  }) as TeeFormValues[];

  const { fields: teeFields } = useFieldArray({
    control: form.control,
    name: "tees",
  });

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 768px)");
    const updateIsDesktop = () => setIsDesktop(mediaQuery.matches);
    updateIsDesktop();
    mediaQuery.addEventListener("change", updateIsDesktop);
    return () => mediaQuery.removeEventListener("change", updateIsDesktop);
  }, []);

  const effectiveSelectedTeeIndex = teeFields[selectedTeeIndex]
    ? selectedTeeIndex
    : 0;
  const selectedTee = teeFields[effectiveSelectedTeeIndex];
  const onSubmit = (values: CourseFormValues) => {
    form.clearErrors("root.server");
    startTransition(async () => {
      const result = await updateCourse({ ...values, id: course.id });
      if (!result.ok) {
        form.setError("root.server", {
          type: "server",
          message: result.error,
        });
        return;
      }
      router.push(`/courses/${result.handle}`);
      router.refresh();
    });
  };

  const onDelete = () => {
    setDeleteError(null);
    startDeleteTransition(async () => {
      const result = await deleteCourse(course.id);
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      router.push("/courses");
      router.refresh();
    });
  };

  const onScorecardImageChange = async (url: string | null) => {
    form.clearErrors("root.server");

    if (!url) return;

    const result = await startExistingCourseScorecardImport({
      courseId: course.id,
      stagedScorecardImageHandle: url,
    });
    if (result.outcome === "rejected") {
      form.setError("root.server", {
        type: "server",
        message: result.error,
      });
      return;
    }
    if (result.outcome === "paused")
      router.push(`/courses/imports/${result.import.id}`);
    if (result.outcome === "published")
      router.push(`/courses/${result.handle}`);
    if (result.outcome === "stale" || result.outcome === "cancelled") {
      form.setError("root.server", {
        type: "server",
        message:
          "The scorecard import is no longer active. Start a new import.",
      });
    }
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-6"
      >
        {serverError ? (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {serverError}
          </p>
        ) : null}

        <section className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Pebble Beach Golf Links" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="handle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Handle</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="pebble-beach" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <FormField
              control={form.control}
              name="imgUrl"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <ImageUploadField
                      value={field.value || null}
                      onChange={(url) => field.onChange(url ?? "")}
                      pathPrefix={`courses/${course.handle}`}
                      uploadUrl={IMAGE_UPLOAD_URL}
                      limits={IMAGE_UPLOAD_LIMITS}
                      aspectRatio={16 / 9}
                      variant="wide"
                      title="Course image"
                      description="Choose a nice landscape photo"
                      onUploadingChange={setIsUploading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="scorecardImgUrl"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <ImageUploadField
                      value={field.value || null}
                      onChange={onScorecardImageChange}
                      pathPrefix={`courses/${course.handle}/scorecards`}
                      uploadUrl={IMAGE_UPLOAD_URL}
                      limits={SCORECARD_IMAGE_UPLOAD_LIMITS}
                      variant="freeform"
                      skipCrop
                      fallback="Upload a photo of the scorecard"
                      title="Scorecard image"
                      description="Crop to show only the table"
                      onUploadingChange={setIsUploading}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Scorecard</h2>

          {teesError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {teesError}
            </p>
          ) : null}

          {isDesktop ? (
            <div className="grid grid-cols-3 gap-2">
              {teeFields.map((field, index) => (
                <TeeEditCard
                  key={field.id}
                  control={form.control}
                  index={index}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Select
                value={String(effectiveSelectedTeeIndex)}
                onValueChange={(value) => setSelectedTeeIndex(Number(value))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select tee" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {teeFields.map((field, index) => (
                      <SelectItem key={field.id} value={String(index)}>
                        {watchedTees[index]?.name?.trim() || `Tee ${index + 1}`}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              {selectedTee ? (
                <TeeEditCard
                  control={form.control}
                  index={effectiveSelectedTeeIndex}
                />
              ) : null}
            </div>
          )}

          <div className="overflow-x-auto rounded-md border">
            <ScorecardTable
              control={form.control}
              selectedTeeIndex={
                isDesktop ? undefined : effectiveSelectedTeeIndex
              }
            />
          </div>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          {confirmingDelete ? (
            <div className="flex w-full flex-col gap-3">
              <p className="text-sm font-medium">
                Are you sure? This permanently deletes this course.
              </p>
              {deleteError ? (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {deleteError}
                </p>
              ) : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isDeleting}
                  onClick={() => {
                    setConfirmingDelete(false);
                    setDeleteError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isDeleting}
                  onClick={onDelete}
                >
                  {isDeleting ? "Deleting…" : "Yes, delete"}
                </Button>
              </div>
            </div>
          ) : (
            <>
              {canDelete ? (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={() => {
                    setDeleteError(null);
                    setConfirmingDelete(true);
                  }}
                  className="sm:mr-auto"
                >
                  Delete course
                </Button>
              ) : null}
              <Button asChild variant="outline" disabled={isPending}>
                <Link href={`/courses/${course.handle}`}>Cancel</Link>
              </Button>
              <Button type="submit" disabled={isPending || isUploading}>
                {isPending ? "Saving…" : "Save changes"}
              </Button>
            </>
          )}
        </div>
      </form>
    </Form>
  );
}
