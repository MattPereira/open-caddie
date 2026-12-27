"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { FormPage } from "@/components/generic/form-page";
import { ImageUploadField } from "@/components/generic/image-upload-field";
import { TextField } from "@/components/generic/text-field";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import { Button } from "@/components/ui/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { handleFromName } from "@/lib/handle";
import {
  IMAGE_UPLOAD_LIMITS,
  IMAGE_UPLOAD_URL,
} from "@/lib/images/upload-limits";
import { getInitials } from "@/modules/players";
import { PlatformAdminField } from "../../_components/platform-admin-field";
import { createPlayer } from "../../actions";
import { PlayerFormSchema, type PlayerFormValues } from "../../schema";

export function NewPlayerForm({
  canAddPlatformAdmins,
}: {
  canAddPlatformAdmins: boolean;
}) {
  const router = useRouter();
  const [notEmailedId, setNotEmailedId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFolder] = useState(() => `users/draft-${crypto.randomUUID()}`);
  const form = useForm<PlayerFormValues>({
    resolver: zodResolver(PlayerFormSchema),
    defaultValues: {
      email: "",
      firstName: "",
      lastName: "",
      username: "",
      image: "",
      platformAdmin: false,
    },
  });
  const [firstName, lastName] = useWatch({
    control: form.control,
    name: ["firstName", "lastName"],
  });
  const { isPending, run } = useFormSubmission(
    form,
    "We couldn't create the Player. Please try again.",
  );

  const submit = (values: PlayerFormValues) =>
    run(async () => {
      const result = await createPlayer({
        ...values,
        username: handleFromName(`${values.firstName} ${values.lastName}`),
      });
      if (!result.ok) return result;
      if (!result.emailed) {
        setNotEmailedId(result.id);
        return;
      }
      router.replace(`/players/${result.id}`);
    });

  if (notEmailedId) {
    return (
      <div className="flex flex-col gap-5">
        <p role="alert">
          {firstName} {lastName} was created, but the sign-in email wasn&apos;t
          sent.{" "}
          {canAddPlatformAdmins
            ? "You can create a sign-in link for them on their page."
            : "They can get one by entering their email on the sign-in page."}
        </p>
        <Button size="xl" asChild>
          <Link href={`/players/${notEmailedId}`} replace>
            Open their page
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <FormPage
      form={form}
      onSubmit={submit}
      submitLabel="Create"
      cancelHref="/players"
      isPending={isPending}
      submitDisabled={isUploading}
    >
      <TextField<PlayerFormValues>
        name="email"
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="off"
        maxLength={254}
        description="We'll email them a sign-in link."
      />
      <TextField<PlayerFormValues>
        name="firstName"
        label="First name"
        autoComplete="off"
        maxLength={50}
      />
      <TextField<PlayerFormValues>
        name="lastName"
        label="Last name"
        autoComplete="off"
        maxLength={50}
      />
      <FormField
        control={form.control}
        name="image"
        render={({ field }) => (
          <FormItem>
            <FormLabel className="text-base">Photo (optional)</FormLabel>
            <FormControl>
              <ImageUploadField
                value={field.value || null}
                onChange={(url) => field.onChange(url ?? "")}
                pathPrefix={uploadFolder}
                uploadUrl={IMAGE_UPLOAD_URL}
                limits={IMAGE_UPLOAD_LIMITS}
                fallback={getInitials({
                  firstName,
                  lastName,
                  username: null,
                })}
                disabled={isPending}
                onUploadingChange={setIsUploading}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {canAddPlatformAdmins && (
        <PlatformAdminField labelClassName="text-base" />
      )}
    </FormPage>
  );
}
