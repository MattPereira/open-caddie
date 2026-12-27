"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { FieldValues, UseFormReturn } from "react-hook-form";

import { FormServerError } from "@/components/generic/form-server-error";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Spinner } from "@/components/ui/spinner";

export function FormPage<Values extends FieldValues, Context, Output>({
  form,
  onSubmit,
  submitLabel,
  cancelHref,
  isPending,
  submitDisabled = false,
  children,
}: {
  form: UseFormReturn<Values, Context, Output>;
  onSubmit: (values: Output) => void;
  submitLabel: string;
  cancelHref: string;
  isPending: boolean;
  submitDisabled?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();

  const cancel = () => {
    if (window.navigation?.canGoBack) router.back();
    else router.push(cancelHref);
  };

  return (
    <Form {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex w-full flex-col gap-5"
      >
        {children}
        <FormServerError />
        <div className="mt-1 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            size="xl"
            disabled={isPending}
            onClick={cancel}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="xl"
            disabled={isPending || submitDisabled}
          >
            {isPending ? <Spinner data-icon="inline-start" /> : null}
            {submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
