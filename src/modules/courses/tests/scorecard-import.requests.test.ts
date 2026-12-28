import { describe, expect, it } from "vitest";

import {
  COURSE_IMPORT_ERRORS,
  CourseScorecardImportIdSchema,
  CourseScorecardImportRevisionSchema,
  ReplaceCourseScorecardImportSchema,
  ResolveCourseScorecardImportSchema,
  StartExistingCourseScorecardImportSchema,
} from "..";

const firstError = (result: {
  success: boolean;
  error?: { issues: { message: string }[] };
}) => result.error?.issues[0].message;

const revision = { importId: "imp-1", expectedRevision: 0 };

describe("Course scorecard import requests", () => {
  describe("import id", () => {
    it("accepts an id and refuses an empty one", () => {
      expect(CourseScorecardImportIdSchema.parse("imp-1")).toBe("imp-1");
      expect(firstError(CourseScorecardImportIdSchema.safeParse(""))).toBe(
        "Import id is required.",
      );
      expect(CourseScorecardImportIdSchema.safeParse(1).success).toBe(false);
    });
  });

  describe("starting an import for an existing course", () => {
    it("accepts a course id and a staged scorecard image", () => {
      const input = { courseId: 3, stagedScorecardImageHandle: "blob/a.png" };
      expect(StartExistingCourseScorecardImportSchema.parse(input)).toEqual(
        input,
      );
    });

    it.each([0, -1, 1.5, "3"])("refuses course id %j", (courseId) => {
      expect(
        StartExistingCourseScorecardImportSchema.safeParse({
          courseId,
          stagedScorecardImageHandle: "blob/a.png",
        }).success,
      ).toBe(false);
    });

    it("refuses a missing scorecard image", () => {
      expect(
        firstError(
          StartExistingCourseScorecardImportSchema.safeParse({
            courseId: 3,
            stagedScorecardImageHandle: "",
          }),
        ),
      ).toBe("Scorecard image is required.");
    });
  });

  describe("naming a revision (cancel, retry)", () => {
    it("accepts an import id and a revision from 0", () => {
      expect(CourseScorecardImportRevisionSchema.parse(revision)).toEqual(
        revision,
      );
    });

    it.each([-1, 0.5, "0", undefined])(
      "refuses expected revision %j",
      (expectedRevision) => {
        expect(
          CourseScorecardImportRevisionSchema.safeParse({
            importId: "imp-1",
            expectedRevision,
          }).success,
        ).toBe(false);
      },
    );

    it("refuses an empty import id", () => {
      expect(
        firstError(
          CourseScorecardImportRevisionSchema.safeParse({
            ...revision,
            importId: "",
          }),
        ),
      ).toBe("Import id is required.");
    });

    it("drops keys the action doesn't take", () => {
      expect(
        CourseScorecardImportRevisionSchema.parse({
          ...revision,
          actorId: "someone-else",
        }),
      ).toEqual(revision);
    });
  });

  describe("replacing the scorecard image", () => {
    it("accepts a revision and a staged image", () => {
      const input = { ...revision, stagedScorecardImageHandle: "blob/b.png" };
      expect(ReplaceCourseScorecardImportSchema.parse(input)).toEqual(input);
    });

    it("refuses a missing image", () => {
      expect(
        firstError(
          ReplaceCourseScorecardImportSchema.safeParse({
            ...revision,
            stagedScorecardImageHandle: "",
          }),
        ),
      ).toBe("Scorecard image is required.");
    });
  });

  describe("resolving an import", () => {
    it("accepts a bare revision", () => {
      expect(ResolveCourseScorecardImportSchema.parse(revision)).toEqual(
        revision,
      );
    });

    it("accepts every resolution the review sends", () => {
      const input = {
        ...revision,
        teeMetadata: { "tee-0": { rating: 71.2, slope: 128 } },
        acknowledgeWarnings: ["warning-0"],
        corrections: {
          tees: {
            "tee-0": {
              name: "Blue",
              color: "#00f",
              rating: 70,
              slope: 120,
              yardages: [400, 380],
            },
          },
          holes: { "hole-0": { hole: 1, par: 4, handicap: 7 } },
        },
        excludeTees: ["tee-1"],
        teeResolutions: {
          "tee-0": { kind: "new" as const },
          "tee-2": { kind: "existing" as const, teeId: 9 },
        },
        placeholderResolutions: {
          "4": { kind: "keep" as const },
          "5": { kind: "map" as const, teeId: "tee-0" },
        },
      };

      expect(ResolveCourseScorecardImportSchema.parse(input)).toEqual(input);
    });

    it.each([
      ["a NaN yardage", { corrections: { tees: { t: { yardages: [NaN] } } } }],
      ["a NaN hole number", { corrections: { holes: { h: { hole: NaN } } } }],
      ["a text par", { corrections: { holes: { h: { par: "4" } } } }],
      ["a text tee name", { corrections: { tees: { t: { name: 5 } } } }],
      ["a text tee color", { corrections: { tees: { t: { color: 5 } } } }],
      ["a text rating", { corrections: { tees: { t: { rating: "70" } } } }],
      ["a text slope", { corrections: { tees: { t: { slope: "120" } } } }],
      ["a text handicap", { corrections: { holes: { h: { handicap: "1" } } } }],
      [
        "an unknown tee correction field",
        { corrections: { tees: { t: { tint: "blue" } } } },
      ],
      [
        "an unknown hole correction field",
        { corrections: { holes: { h: { length: 400 } } } },
      ],
      ["corrections as a list", { corrections: [] }],
      ["tee corrections as a list", { corrections: { tees: [] } }],
      ["a tee correction as text", { corrections: { tees: { t: "Blue" } } }],
      ["a hole correction as text", { corrections: { holes: { h: "4" } } }],
      ["yardages as text", { corrections: { tees: { t: { yardages: "1" } } } }],
      ["tee metadata without a slope", { teeMetadata: { t: { rating: 70 } } }],
      ["tee metadata as text", { teeMetadata: { t: "70/120" } }],
      ["tee metadata as a list", { teeMetadata: [] }],
      [
        "a text rating in metadata",
        { teeMetadata: { t: { rating: "x", slope: 1 } } },
      ],
      ["a warning id as a number", { acknowledgeWarnings: [0] }],
      ["warnings as text", { acknowledgeWarnings: "warning-0" }],
      ["an excluded tee as a number", { excludeTees: [1] }],
      ["excluded tees as text", { excludeTees: "tee-1" }],
      [
        "an unknown tee resolution",
        { teeResolutions: { t: { kind: "merge" } } },
      ],
      [
        "an existing tee with no id",
        { teeResolutions: { t: { kind: "existing" } } },
      ],
      [
        "an existing tee id as text",
        { teeResolutions: { t: { kind: "existing", teeId: "9" } } },
      ],
      ["tee resolutions as a list", { teeResolutions: [] }],
      [
        "an unknown placeholder resolution",
        { placeholderResolutions: { "4": { kind: "drop" } } },
      ],
      [
        "a mapped placeholder with no tee",
        { placeholderResolutions: { "4": { kind: "map" } } },
      ],
      ["placeholder resolutions as a list", { placeholderResolutions: [] }],
    ])("refuses %s as invalid_resolution", (_label, resolution) => {
      expect(
        firstError(
          ResolveCourseScorecardImportSchema.safeParse({
            ...revision,
            ...resolution,
          }),
        ),
      ).toBe(COURSE_IMPORT_ERRORS.invalid_resolution);
    });
  });
});
