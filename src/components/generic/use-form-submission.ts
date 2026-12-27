import { useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { FieldValues, UseFormReturn } from "react-hook-form";

export function useFormSubmission<Values extends FieldValues, Context, Output>(
  form: UseFormReturn<Values, Context, Output>,
  failureMessage: string,
) {
  const [isPending, startTransition] = useTransition();

  const run = (send: () => Promise<{ error: string } | undefined>) => {
    form.clearErrors("root.server");
    startTransition(async () => {
      try {
        const refused = await send();
        if (refused) form.setError("root.server", { message: refused.error });
      } catch (thrown) {
        unstable_rethrow(thrown);
        form.setError("root.server", { message: failureMessage });
      }
    });
  };

  return { isPending, run };
}
