import { z } from "zod";

const requiredSeasonId = z
  .union([z.number().int().positive(), z.literal("")])
  .transform((value, ctx) => {
    if (value === "") {
      ctx.addIssue({ code: "custom", message: "Season is required" });
      return z.NEVER;
    }
    return value;
  });

export const TournamentFormSchema = z.object({
  clubHandle: z.string().trim().min(1, "Club is required"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date is required"),
  seasonId: z.union([z.number().int().positive(), z.literal("")]),
  startNextSeason: z.boolean(),
  courseHandle: z.string().trim().min(1, "Course is required"),
  teeId: z.number().int().positive("Tee is required"),
});

export const TournamentUpdateSchema = TournamentFormSchema.extend({
  id: z.number().int().positive(),
  seasonId: requiredSeasonId,
});

export type TournamentFormValues = z.input<typeof TournamentFormSchema>;
