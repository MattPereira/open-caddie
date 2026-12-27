"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { FormPageActions } from "@/components/generic/form-page-actions";
import { FormServerError } from "@/components/generic/form-server-error";
import { TextField } from "@/components/generic/text-field";
import { useFormSubmission } from "@/components/generic/use-form-submission";
import { Form } from "@/components/ui/form";
import { countedRoundLimitFields } from "@/modules/clubs";
import { updateClub } from "../../../actions";
import {
  ClubFormSchema,
  type ClubFormValues,
  type PointRules,
} from "../../../schema";
import { CountedRoundsFields } from "./counted-rounds-fields";
import { PointRulesFields } from "./point-rules-fields";

type EditableClub = {
  handle: string;
  name: string;
  logo: string | null;
  pointRules: PointRules;
  countedRoundLimit: number | null;
};

export function EditClubForm({ club }: { club: EditableClub }) {
  const router = useRouter();
  const clubHref = `/clubs/${club.handle}`;
  const form = useForm<ClubFormValues>({
    resolver: zodResolver(ClubFormSchema),
    defaultValues: {
      handle: club.handle,
      name: club.name,
      logo: club.logo ?? "",
      pointRules: club.pointRules,
      countedRoundLimit: countedRoundLimitFields(club.countedRoundLimit),
    },
  });
  const { isPending, run } = useFormSubmission(
    form,
    "We couldn't save your Club. Please try again.",
  );

  const submit = (values: ClubFormValues) =>
    run(async () => {
      const result = await updateClub(values);
      if (!result.ok) return result;
      router.push(clubHref);
    });

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(submit)}
        className="flex flex-col gap-5"
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <TextField<ClubFormValues> name="name" label="Name" maxLength={100} />
          <TextField<ClubFormValues>
            name="handle"
            label="Web address"
            readOnly
            description="This can't be changed."
          />
          <TextField<ClubFormValues>
            name="logo"
            label="Logo URL (optional)"
            type="url"
            inputMode="url"
            placeholder="https://…"
          />
        </div>

        <CountedRoundsFields control={form.control} />
        <PointRulesFields control={form.control} />

        <FormServerError />
        <FormPageActions
          submitLabel="Save"
          cancelHref={clubHref}
          isPending={isPending}
        />
      </form>
    </Form>
  );
}
