import { useFormState } from "react-hook-form";

export function FormServerError() {
  const message = useFormState().errors.root?.server?.message;
  if (!message) return null;

  return (
    <p
      role="alert"
      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {message}
    </p>
  );
}
