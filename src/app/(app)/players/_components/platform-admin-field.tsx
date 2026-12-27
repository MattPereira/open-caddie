import { useFormContext } from "react-hook-form";

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import type { PlayerFormValues } from "../schema";

export function PlatformAdminField({
  labelClassName,
}: {
  labelClassName?: string;
}) {
  const { control } = useFormContext<PlayerFormValues>();

  return (
    <FormField
      control={control}
      name="platformAdmin"
      render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between space-y-0 rounded-md border p-3">
          <div className="space-y-0.5">
            <FormLabel className={labelClassName}>Platform Admin</FormLabel>
            <FormDescription>
              Can manage anything in Open Caddie
            </FormDescription>
          </div>
          <FormControl>
            <Switch checked={field.value} onCheckedChange={field.onChange} />
          </FormControl>
        </FormItem>
      )}
    />
  );
}
