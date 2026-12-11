import { z } from "zod";

// The client shows a refused import's error as-is, and the importer reports a
// resolution it can't apply as "invalid_resolution". A malformed one reads the
// same. z.number() refuses NaN, so a correction typed as "abc" is refused here
// rather than stored.
const INVALID_RESOLUTION = { error: "invalid_resolution" } as const;

const number = () => z.number(INVALID_RESOLUTION);
const string = () => z.string(INVALID_RESOLUTION);
const recordOf = <Value extends z.ZodType>(value: Value) =>
  z.record(string(), value, INVALID_RESOLUTION);

export const CourseScorecardImportIdSchema = z
  .string()
  .min(1, "Import id is required.");

const StagedScorecardImageHandleSchema = z
  .string()
  .min(1, "Scorecard image is required.");

export const StartExistingCourseScorecardImportSchema = z.object({
  courseId: z.number().int().positive(),
  stagedScorecardImageHandle: StagedScorecardImageHandleSchema,
});

export const CourseScorecardImportRevisionSchema = z.object({
  importId: CourseScorecardImportIdSchema,
  expectedRevision: z.number().int().nonnegative(),
});

export const ReplaceCourseScorecardImportSchema =
  CourseScorecardImportRevisionSchema.extend({
    stagedScorecardImageHandle: StagedScorecardImageHandleSchema,
  });

// Strict so an unknown correction field is refused, not silently dropped.
export const TeeCorrectionSchema = z.strictObject(
  {
    name: string().optional(),
    color: string().optional(),
    rating: number().optional(),
    slope: number().optional(),
    yardages: z.array(number(), INVALID_RESOLUTION).optional(),
  },
  INVALID_RESOLUTION,
);

export const HoleCorrectionSchema = z.strictObject(
  {
    hole: number().optional(),
    par: number().optional(),
    handicap: number().optional(),
  },
  INVALID_RESOLUTION,
);

const TeeResolutionSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("new") }),
    z.object({ kind: z.literal("existing"), teeId: number() }),
  ],
  INVALID_RESOLUTION,
);

const PlaceholderResolutionSchema = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("keep") }),
    z.object({ kind: z.literal("map"), teeId: string() }),
  ],
  INVALID_RESOLUTION,
);

/**
 * The shape of a resolve request. Whether each id, value and resolution fits
 * the import is the importer's check, against the stored document.
 */
export const ResolveCourseScorecardImportSchema =
  CourseScorecardImportRevisionSchema.extend({
    teeMetadata: recordOf(
      z.object({ rating: number(), slope: number() }, INVALID_RESOLUTION),
    ).optional(),
    acknowledgeWarnings: z.array(string(), INVALID_RESOLUTION).optional(),
    corrections: z
      .object(
        {
          tees: recordOf(TeeCorrectionSchema).optional(),
          holes: recordOf(HoleCorrectionSchema).optional(),
        },
        INVALID_RESOLUTION,
      )
      .optional(),
    excludeTees: z.array(string(), INVALID_RESOLUTION).optional(),
    teeResolutions: recordOf(TeeResolutionSchema).optional(),
    placeholderResolutions: recordOf(PlaceholderResolutionSchema).optional(),
  });
