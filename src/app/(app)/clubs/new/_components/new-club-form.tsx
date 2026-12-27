"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
import { TextField } from "@/components/generic/text-field";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import { Form } from "@/components/ui/form";
import { handleFromName } from "@/lib/handle";
import { DEFAULT_COUNTED_ROUND_LIMIT } from "@/modules/clubs";
import { createClub } from "../../actions";
import { ClubCreateSchema, type ClubCreateValues } from "../../schema";

export function NewClubForm() {
  const router = useRouter();
  const form = useForm<ClubCreateValues>({
    resolver: zodResolver(ClubCreateSchema),
    defaultValues: { name: "", logo: "" },
  });
  const { isPending, run } = useFormSubmission(
    form,
    "We couldn't create your Club. Please try again.",
  );

  const submit = (values: ClubCreateValues) =>
    run(async () => {
      const result = await createClub(values);
      if (!result.ok) return result;
      router.replace(`/clubs/${handleFromName(values.name)}`);
    });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex w-full flex-col gap-5"
      >
        <TextField<ClubCreateValues> name="name" label="Name" maxLength={100} />
        <TextField<ClubCreateValues>
          name="logo"
          label="Logo URL (optional)"
          type="url"
          inputMode="url"
          placeholder="https://…"
        />
        <p className="text-sm text-muted-foreground">
          Point Rules start at 0 and the best {DEFAULT_COUNTED_ROUND_LIMIT}{" "}
          Rounds count. Change both from Edit Club.
        </p>
        <FormServerError />
        <FormPageActions
          submitLabel="Create"
          cancelHref="/clubs"
          isPending={isPending}
        />
      </form>
    </Form>
  );
}
