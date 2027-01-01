import { z } from "zod";

import { handleFromName } from "@/lib/handle";
import {
  CountedRoundLimitFieldsSchema,
  CountedRoundLimitSchema,
  PointRulesSchema,
  type PointRules,
} from "@/modules/clubs";

export const ClubFormSchema = z.object({
  handle: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(100),
  logo: z.union([z.url("Must be a valid URL").max(2048), z.literal("")]),
  pointRules: PointRulesSchema,
  countedRoundLimit: CountedRoundLimitFieldsSchema,
});

export const ClubCreateSchema = ClubFormSchema.pick({ logo: true }).extend({
  name: ClubFormSchema.shape.name.refine(
    (name) => handleFromName(name) !== "",
    "Name needs a letter or number",
  ),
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

export const AvailabilityAnswerSchema = z.object({
  requestId: z.number().int().positive(),
  canPlayDays: z.array(z.iso.date()),
});

export const AvailabilityRequestSchema = z.object({
  clubId: ClubMembershipSchema.shape.clubId,
  days: AvailabilityAnswerSchema.shape.canPlayDays,
});

export const AnswerForPlayerSchema = AvailabilityAnswerSchema.extend({
  playerId: ClubMembershipSchema.shape.playerId,
});

export const AvailabilityEmailOptOutSchema = ClubMembershipSchema.extend({
  hasOptedOut: z.boolean(),
});
