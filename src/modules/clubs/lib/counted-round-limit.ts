import { z } from "zod";

export const DEFAULT_COUNTED_ROUND_LIMIT = 10;

const LimitSchema = z
  .number({ message: "Enter how many Rounds count" })
  .int("Must be a whole number")
  .min(1, "Must be from 1 to 99")
  .max(99, "Must be from 1 to 99");

export const CountedRoundLimitFieldsSchema = z
  .object({
    everyRoundCounts: z.boolean(),
    best: z.union([z.number(), z.literal("")]),
  })
  .superRefine(({ everyRoundCounts, best }, ctx) => {
    if (everyRoundCounts) return;
    const parsed = LimitSchema.safeParse(best);
    if (parsed.success) return;
    for (const issue of parsed.error.issues) {
      ctx.addIssue({ ...issue, path: ["best"] });
    }
  });

export const CountedRoundLimitSchema = CountedRoundLimitFieldsSchema.transform(
  ({ everyRoundCounts, best }) => (everyRoundCounts ? null : Number(best)),
);

export type CountedRoundLimitFields = z.infer<
  typeof CountedRoundLimitFieldsSchema
>;

export function countedRoundLimitFields(
  limit: number | null,
): CountedRoundLimitFields {
  return {
    everyRoundCounts: limit === null,
    best: limit ?? DEFAULT_COUNTED_ROUND_LIMIT,
  };
}

export function countedRoundsLine(countedRoundLimit: number | null): string {
  if (countedRoundLimit === null) return "All rounds count";
  if (countedRoundLimit === 1) return "Best round counts";
  return `Best ${countedRoundLimit} rounds count`;
}
