"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { FormPage } from "@/components/generic/form-page";
import { TextField } from "@/components/generic/text-field";
import { useFormSubmission } from "@/components/generic/use-form-submission";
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
    <FormPage
      form={form}
      onSubmit={submit}
      submitLabel="Save"
      cancelHref={clubHref}
      isPending={isPending}
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <TextField<ClubFormValues> name="name" label="Name" maxLength={100} />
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
    </FormPage>
  );
}
