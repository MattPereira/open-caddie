import { z } from "zod";
import {
  CountedRoundLimitFieldsSchema,
  CountedRoundLimitSchema,
  PointRulesSchema,
  type PointRules,
} from "@/modules/clubs";

export const ClubFormSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(1, "Web address is required")
    .max(50)
    .regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers, and hyphens only"),
  name: z.string().trim().min(1, "Name is required").max(100),
  logo: z.union([z.url("Must be a valid URL").max(2048), z.literal("")]),
  pointRules: PointRulesSchema,
  countedRoundLimit: CountedRoundLimitFieldsSchema,
});

export const ClubCreateSchema = ClubFormSchema.pick({
  handle: true,
  name: true,
  logo: true,
});

export type ClubCreateValues = z.infer<typeof ClubCreateSchema>;

export type ClubFormValues = z.infer<typeof ClubFormSchema>;

export const ClubWriteSchema = ClubFormSchema.extend({
  countedRoundLimit: CountedRoundLimitSchema,
});
export type { PointRules };

export const ClubMembershipSchema = z.object({
  clubId: z.number().int().positive(),
  playerId: z.string().min(1),
});
