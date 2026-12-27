import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";

const tallerTapArea =
  "relative after:absolute after:inset-x-0 after:-inset-y-1.5";

export function CreateButton({
  noun,
  ...props
}: Omit<ComponentProps<typeof Button>, "size" | "className" | "aria-label"> & {
  noun: string;
}) {
  return (
    <Button
      size="lg"
      className={tallerTapArea}
      aria-label={`Create ${noun}`}
      {...props}
    />
  );
}
