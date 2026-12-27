"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
import { ImageUploadField } from "@/components/generic/image-upload-field";
import { ParsingOverlay } from "@/components/generic/parsing-overlay";
import { TextField } from "@/components/generic/text-field";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
} from "@/components/ui/form";
import {
  IMAGE_UPLOAD_LIMITS,
  IMAGE_UPLOAD_URL,
  SCORECARD_IMAGE_UPLOAD_LIMITS,
} from "@/lib/images/upload-limits";
import { startCourseScorecardImport } from "../../actions";
import {
  CourseCreateInputSchema,
  type CourseCreateInputValues,
} from "../../schema";

export function NewCourseForm() {
  const router = useRouter();
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUploadingScorecard, setIsUploadingScorecard] = useState(false);
  const [uploadFolder] = useState(() => `courses/draft-${crypto.randomUUID()}`);
  const form = useForm<CourseCreateInputValues>({
    resolver: zodResolver(CourseCreateInputSchema),
    defaultValues: { name: "", imgUrl: "", scorecardImgUrl: "" },
  });
  const { isPending, run } = useFormSubmission(
    form,
    "We couldn't create your Course. Please try again.",
  );

  const submit = (values: CourseCreateInputValues) =>
    run(async () => {
      const result = await startCourseScorecardImport(values);
      if (result.outcome === "published") {
        router.replace(`/courses/${result.handle}`);
        return;
      }
      if (result.outcome === "paused") {
        router.replace(`/courses/imports/${result.import.id}`);
        return;
      }
      return {
        error:
          result.outcome === "rejected"
            ? result.error
            : "Course import was cancelled.",
      };
    });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex w-full flex-col gap-5"
      >
        <ParsingOverlay
          active={isPending}
          title="Setting up your course"
          messages={[
            "Reading the scorecard…",
            "Mapping out the tees…",
            "Measuring hole yardages…",
            "Noting pars and handicaps…",
          ]}
        />
        <TextField<CourseCreateInputValues>
          name="name"
          label="Name"
          maxLength={100}
          placeholder="Pebble Beach Golf Links"
        />
        <FormField
          control={form.control}
          name="imgUrl"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <ImageUploadField
                  compact
                  value={field.value || null}
                  onChange={(url) => field.onChange(url ?? "")}
                  pathPrefix={uploadFolder}
                  uploadUrl={IMAGE_UPLOAD_URL}
                  limits={IMAGE_UPLOAD_LIMITS}
                  aspectRatio={16 / 9}
                  variant="wide"
                  title="Course photo"
                  description="A landscape photo works best."
                  fallback="Upload a photo of the Course"
                  disabled={isPending}
                  onUploadingChange={setIsUploadingPhoto}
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
                  compact
                  value={field.value || null}
                  onChange={(url) => field.onChange(url ?? "")}
                  pathPrefix={`${uploadFolder}/scorecards`}
                  uploadUrl={IMAGE_UPLOAD_URL}
                  limits={SCORECARD_IMAGE_UPLOAD_LIMITS}
                  variant="freeform"
                  title="Scorecard photo"
                  description="We read the tees and holes from it. Crop to show only the table."
                  fallback="Upload a photo of the blank scorecard"
                  disabled={isPending}
                  onUploadingChange={setIsUploadingScorecard}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormServerError />
        <FormPageActions
          submitLabel="Create"
          cancelHref="/courses"
          isPending={isPending}
          submitDisabled={isUploadingPhoto || isUploadingScorecard}
        />
      </form>
    </Form>
  );
}
