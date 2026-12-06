import { required } from "@/lib/required";
import type { Scorecard, ScorecardWarning } from "./parser";
import { HOLE_COUNT } from "../holes";
import { TEE_RATING_MIN, TEE_SLOPE_MIN, TEE_SLOPE_MAX } from "../tee-limits";

export const IMPORT_DOCUMENT_VERSION = 1;
export const IMPORT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export type ParsedTee = Pick<
  Scorecard["tees"][number],
  "name" | "color" | "rating" | "slope" | "yardages"
>;
export type ParsedHole = Scorecard["holes"][number];
export type TeeCorrection = {
  name?: string;
  color?: string;
  rating?: number;
  slope?: number;
  yardages?: number[];
};
export type HoleCorrection = { hole?: number; par?: number; handicap?: number };

export type ImportDocument = {
  version: typeof IMPORT_DOCUMENT_VERSION;
  name: string;
  courseId?: number;
  handle?: string;
  existingTees?: Array<{
    id: number;
    name: string;
    color: string | null;
    rating: string;
    slope: number;
    sortOrder: number;
  }>;
  existingCourseFingerprint?: string;
  parserModel?: string;
  tees: ParsedTee[];
  holes: ParsedHole[];
  warnings: ScorecardWarning[];
  acknowledgedWarnings: string[];
  excludedTeeIndexes: number[];
  teeResolutions: Record<
    string,
    { kind: "new" } | { kind: "existing"; teeId: number }
  >;
  placeholderResolutions: Record<
    string,
    { kind: "keep" } | { kind: "map"; teeId: string }
  >;
  parseFailed: boolean;
  audit: Array<{
    event:
      | "started"
      | "resolved"
      | "retried"
      | "retry_failed"
      | "replaced_image"
      | "published"
      | "cancelled"
      | "stale";
    actorId: string;
    at: string;
    decision?: ContinueCourseScorecardImportInput["intent"];
  }>;
};

export type CourseScorecardImportView = {
  id: string;
  status: "paused" | "published" | "stale" | "cancelled";
  revision: number;
  expiresAt: Date | null;
  target:
    | { kind: "new"; name: string; handle: string }
    | { kind: "existing"; id: number; name: string; handle: string };
  parsed: {
    tees: Array<ParsedTee & { id: string; excluded: boolean }>;
    holes: Array<ParsedHole & { id: string }>;
  };
  proposedMatches: Array<{
    teeId: string;
    parsedName: string;
    kind: "new" | "exact" | "ambiguous";
    existingTeeIds: number[];
  }>;
  allowedIntents: Array<
    "resolve" | "cancel" | "retry_parsing" | "replace_scorecard_image"
  >;
  prompts: Array<
    | { id: string; kind: "tee_metadata"; teeIndex: number; teeName: string }
    | { id: string; kind: "tee_validation"; teeIndex: number; teeName: string }
    | {
        id: string;
        kind: "tee_match";
        teeIndex: number;
        teeName: string;
        existingTeeIds: number[];
      }
    | { id: string; kind: "placeholder_tee"; teeId: number; teeName: string }
    | { id: string; kind: "hole_validation"; holeIndex: number }
    | { id: "course:holes:validation"; kind: "course_holes_validation" }
    | { id: string; kind: "warning_acknowledgement"; warning: string }
    | { id: "retry:parsing"; kind: "retry_parsing" }
    | { id: "replace:scorecard-image"; kind: "replace_scorecard_image" }
  >;
  audit?: {
    creatorId?: string;
    lastEditorId?: string;
    parserModel?: string;
    warnings: string[];
    decisions: Array<{
      actorId: string;
      at: string;
      decision: ContinueCourseScorecardImportInput["intent"];
    }>;
    events: ImportDocument["audit"];
  };
};

export type ImportOutcome =
  | { outcome: "published"; import: CourseScorecardImportView; handle: string }
  | { outcome: "paused"; import: CourseScorecardImportView }
  | { outcome: "stale"; import: CourseScorecardImportView }
  | { outcome: "cancelled"; import: CourseScorecardImportView }
  | { outcome: "rejected"; reason: string; import?: CourseScorecardImportView };

export type StartCourseScorecardImportInput = {
  actorId: string;
  target:
    | { kind: "new"; name: string }
    | { kind: "existing"; courseId: number };
  stagedScorecardImageHandle: string;
  stagedCourseImageHandle?: string;
};

export type ContinueCourseScorecardImportInput = {
  actorId: string;
  importId: string;
  expectedRevision: number;
  intent:
    | { kind: "cancel" }
    | { kind: "retry_parsing" }
    | { kind: "replace_scorecard_image"; stagedScorecardImageHandle: string }
    | {
        kind: "resolve";
        teeMetadata?: Record<string, { rating: number; slope: number }>;
        acknowledgeWarnings?: string[];
        corrections?: {
          tees?: Record<string, TeeCorrection>;
          holes?: Record<string, HoleCorrection>;
        };
        excludeTees?: string[];
        teeResolutions?: Record<
          string,
          { kind: "new" } | { kind: "existing"; teeId: number }
        >;
        placeholderResolutions?: Record<
          string,
          { kind: "keep" } | { kind: "map"; teeId: string }
        >;
      };
};

export type ScorecardImportDependencies = {
  parseScorecardImage: (stagedImageHandle: string) => Promise<{
    scorecard: { tees: ParsedTee[]; holes: ParsedHole[] };
    warnings: ScorecardWarning[];
    parserModel?: string;
  }>;
  now?: () => Date;
  deleteStagedImage?: (handle: string) => Promise<boolean>;
};

export function promptIdForTee(index: number) {
  return `tee:${index}:metadata`;
}

export function teeIdFor(index: number) {
  return `tee:${index}`;
}

export function holeIdFor(index: number) {
  return `hole:${index}`;
}

export function warningIdFor(index: number) {
  return `warning:${index}`;
}

export function normalizedTeeName(value: string) {
  return value.trim().toLowerCase();
}

export function isPlaceholderTee(value: string) {
  return ["unknown", "unkown"].includes(normalizedTeeName(value));
}

export function exactMatches(document: ImportDocument, tee: ParsedTee) {
  return (document.existingTees ?? []).filter(
    (existing) =>
      normalizedTeeName(existing.name) === normalizedTeeName(tee.name),
  );
}

export function defaultTeeResolutions(
  document: ImportDocument,
  tees: ParsedTee[],
): ImportDocument["teeResolutions"] {
  const resolutions: ImportDocument["teeResolutions"] = {};
  if (!document.existingTees) return resolutions;
  for (const [index, tee] of tees.entries()) {
    const matches = exactMatches(document, tee);
    if (matches.length === 1)
      resolutions[teeIdFor(index)] = { kind: "existing", teeId: matches[0].id };
    else if (matches.length === 0)
      resolutions[teeIdFor(index)] = { kind: "new" };
  }
  return resolutions;
}

export function readDocument(value: unknown): ImportDocument {
  const document = value as ImportDocument;
  if (document?.version !== IMPORT_DOCUMENT_VERSION) {
    throw new Error("Unsupported Course Scorecard Import document version");
  }
  return document;
}

export function promptsFor(
  document: ImportDocument,
): CourseScorecardImportView["prompts"] {
  const excluded = new Set(document.excludedTeeIndexes ?? []);
  const metadata = document.tees.flatMap((tee, teeIndex) => {
    const resolution = document.teeResolutions?.[teeIdFor(teeIndex)];
    const mappedPlaceholder = Object.entries(
      document.placeholderResolutions ?? {},
    ).find(
      ([, value]) => value.kind === "map" && value.teeId === teeIdFor(teeIndex),
    );
    const matched =
      resolution?.kind === "existing"
        ? (document.existingTees ?? []).find(
            (existing) => existing.id === resolution.teeId,
          )
        : mappedPlaceholder
          ? (document.existingTees ?? []).find(
              (existing) => existing.id === Number(mappedPlaceholder[0]),
            )
          : undefined;
    return !excluded.has(teeIndex) &&
      ((tee.rating == null && !matched) || (tee.slope == null && !matched))
      ? [
          {
            id: promptIdForTee(teeIndex),
            kind: "tee_metadata" as const,
            teeIndex,
            teeName: tee.name,
          },
        ]
      : [];
  });
  const teeMatches = document.existingTees
    ? document.tees.flatMap((tee, teeIndex) => {
        const mappedPlaceholder = Object.values(
          document.placeholderResolutions ?? {},
        ).some(
          (resolution) =>
            resolution.kind === "map" &&
            resolution.teeId === teeIdFor(teeIndex),
        );
        if (
          excluded.has(teeIndex) ||
          mappedPlaceholder ||
          document.teeResolutions?.[teeIdFor(teeIndex)]
        )
          return [];
        const matches = exactMatches(document, tee);
        return matches.length === 1
          ? []
          : [
              {
                id: `${teeIdFor(teeIndex)}:match`,
                kind: "tee_match" as const,
                teeIndex,
                teeName: tee.name,
                existingTeeIds: matches.map((match) => match.id),
              },
            ];
      })
    : [];
  const teeValidation = document.tees.flatMap((tee, teeIndex) =>
    !excluded.has(teeIndex) &&
    !validTeeForCourse(tee, document, excluded, teeIndex)
      ? [
          {
            id: `${teeIdFor(teeIndex)}:validation`,
            kind: "tee_validation" as const,
            teeIndex,
            teeName: tee.name,
          },
        ]
      : [],
  );
  const holeValidation = document.existingTees
    ? []
    : document.holes.flatMap((hole, holeIndex) =>
        !validHole(hole, holeIndex, document.holes)
          ? [
              {
                id: `${holeIdFor(holeIndex)}:validation`,
                kind: "hole_validation" as const,
                holeIndex,
              },
            ]
          : [],
      );
  const courseHoleValidation = document.existingTees
    ? []
    : document.holes.length === HOLE_COUNT
      ? []
      : [
          {
            id: "course:holes:validation" as const,
            kind: "course_holes_validation" as const,
          },
        ];
  const warnings = document.warnings
    .map((warning, index) => ({ warning, id: warningIdFor(index) }))
    .filter(({ warning }) => !document.existingTees || warning.scope === "tee")
    .filter(({ id }) => !document.acknowledgedWarnings.includes(id))
    .map(({ warning, id }) => ({
      id,
      kind: "warning_acknowledgement" as const,
      warning: warning.message,
    }));
  const placeholders = (document.existingTees ?? []).flatMap((tee) =>
    isPlaceholderTee(tee.name) &&
    !document.placeholderResolutions?.[String(tee.id)]
      ? [
          {
            id: `placeholder:${tee.id}`,
            kind: "placeholder_tee" as const,
            teeId: tee.id,
            teeName: tee.name,
          },
        ]
      : [],
  );
  return [
    ...metadata,
    ...teeMatches,
    ...teeValidation,
    ...holeValidation,
    ...courseHoleValidation,
    ...warnings,
    ...placeholders,
    ...(document.parseFailed
      ? [
          { id: "retry:parsing" as const, kind: "retry_parsing" as const },
          {
            id: "replace:scorecard-image" as const,
            kind: "replace_scorecard_image" as const,
          },
        ]
      : []),
  ];
}

export function toView(row: {
  id: string;
  status: "paused" | "published" | "stale" | "cancelled";
  revision: number;
  expiresAt: Date | null;
  reservedHandle: string | null;
  createdByPlayerId?: string;
  lastEditedByPlayerId?: string;
  document: unknown;
}): CourseScorecardImportView {
  const document = readDocument(row.document);
  const audit =
    row.status === "paused"
      ? undefined
      : {
          creatorId: row.createdByPlayerId,
          lastEditorId: row.lastEditedByPlayerId,
          parserModel: document.parserModel,
          warnings: document.warnings.map((warning) => warning.message),
          decisions: document.audit.flatMap((event) =>
            event.decision
              ? [
                  {
                    actorId: event.actorId,
                    at: event.at,
                    decision: event.decision,
                  },
                ]
              : [],
          ),
          events: document.audit,
        };
  return {
    id: row.id,
    status: row.status,
    revision: row.revision,
    expiresAt: row.expiresAt,
    target: row.reservedHandle
      ? { kind: "new", name: document.name, handle: row.reservedHandle }
      : {
          kind: "existing",
          id: required(document.courseId, "existing course id"),
          name: document.name,
          handle: required(document.handle, "existing course handle"),
        },
    parsed: {
      tees: document.tees.map((tee, index) => ({
        ...tee,
        id: teeIdFor(index),
        excluded: (document.excludedTeeIndexes ?? []).includes(index),
      })),
      holes: document.holes.map((hole, index) => ({
        ...hole,
        id: holeIdFor(index),
      })),
    },
    proposedMatches: document.tees.map((tee, index) => {
      const matches = exactMatches(document, tee);
      return {
        teeId: teeIdFor(index),
        parsedName: tee.name,
        kind:
          matches.length === 1
            ? "exact"
            : matches.length === 0
              ? "new"
              : "ambiguous",
        existingTeeIds: matches.map((match) => match.id),
      };
    }),
    allowedIntents:
      row.status !== "paused"
        ? []
        : document.parseFailed
          ? ["cancel", "retry_parsing", "replace_scorecard_image"]
          : ["resolve", "cancel"],
    prompts: row.status === "paused" ? promptsFor(document) : [],
    ...(audit ? { audit } : {}),
  };
}

export function validTee(tee: ParsedTee) {
  return (
    Boolean(tee.name.trim()) &&
    tee.rating != null &&
    tee.rating > TEE_RATING_MIN &&
    tee.slope != null &&
    tee.slope >= TEE_SLOPE_MIN &&
    tee.slope <= TEE_SLOPE_MAX &&
    tee.yardages.length === HOLE_COUNT &&
    tee.yardages.every(
      (yards) => Number.isInteger(yards) && yards >= 50 && yards <= 800,
    )
  );
}

export function validTeeForCourse(
  tee: ParsedTee,
  document: ImportDocument,
  excluded: Set<number>,
  teeIndex?: number,
) {
  const resolution =
    teeIndex == null
      ? undefined
      : document.teeResolutions?.[teeIdFor(teeIndex)];
  const mappedPlaceholder =
    teeIndex == null
      ? undefined
      : Object.entries(document.placeholderResolutions ?? {}).find(
          ([, value]) =>
            value.kind === "map" && value.teeId === teeIdFor(teeIndex),
        );
  const fallback =
    resolution?.kind === "existing"
      ? (document.existingTees ?? []).find(
          (existing) => existing.id === resolution.teeId,
        )
      : mappedPlaceholder
        ? (document.existingTees ?? []).find(
            (existing) => existing.id === Number(mappedPlaceholder[0]),
          )
        : undefined;
  if (
    !validTee({
      ...tee,
      rating: tee.rating ?? (fallback ? Number(fallback.rating) : undefined),
      slope: tee.slope ?? fallback?.slope,
    })
  )
    return false;
  const name = tee.name.trim().toLowerCase();
  return (
    document.tees.filter(
      (candidate, index) =>
        !excluded.has(index) && candidate.name.trim().toLowerCase() === name,
    ).length === 1
  );
}

export function isTeeCorrection(value: unknown): value is TeeCorrection {
  if (!value || typeof value !== "object") return false;
  const correction = value as Record<string, unknown>;
  return Object.entries(correction).every(([key, field]) =>
    key === "name" || key === "color"
      ? typeof field === "string"
      : key === "rating" || key === "slope"
        ? typeof field === "number"
        : key === "yardages" &&
          Array.isArray(field) &&
          field.every((yardage) => typeof yardage === "number"),
  );
}

export function isHoleCorrection(value: unknown): value is HoleCorrection {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value as Record<string, unknown>).every(
    ([key, field]) =>
      (key === "hole" || key === "par" || key === "handicap") &&
      typeof field === "number",
  );
}

export function validHole(
  hole: ParsedHole,
  index: number,
  holes: ParsedHole[],
) {
  return (
    hole.hole === index + 1 &&
    hole.par >= 2 &&
    hole.par <= 7 &&
    hole.handicap >= 1 &&
    hole.handicap <= HOLE_COUNT &&
    holes.filter((candidate) => candidate.handicap === hole.handicap).length ===
      1
  );
}

export function validNewCourseScorecard(document: ImportDocument) {
  const excluded = new Set(document.excludedTeeIndexes ?? []);
  const tees = document.tees.filter((_, index) => !excluded.has(index));
  if (tees.length === 0 || document.holes.length !== HOLE_COUNT) return false;
  const normalizedNames = new Set<string>();
  for (const tee of tees) {
    if (!validTee(tee)) return false;
    const normalized = tee.name.trim().toLowerCase();
    if (normalizedNames.has(normalized)) return false;
    normalizedNames.add(normalized);
  }
  for (const [index, hole] of document.holes.entries()) {
    if (!validHole(hole, index, document.holes)) return false;
  }
  return true;
}
