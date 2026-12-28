import { beforeEach, expect, it, vi } from "vitest";

import { COURSE_LOCKED_ERROR } from "@/modules/courses";
import {
  continueCourseScorecardImport,
  startCourseScorecardImport,
} from "./actions";

const { start, getSession, storedPlayers } = vi.hoisted(() => ({
  start: vi.fn(),
  getSession: vi.fn(),
  storedPlayers: vi.fn(),
}));
vi.mock("@/modules/courses/server", () => ({
  courseScorecardImporter: { start },
}));
vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => ({ limit: storedPlayers }) }),
    }),
  },
}));
vi.mock("@/auth", () => ({ getSession }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const values = {
  name: "Pebble Beach",
  imgUrl: "https://example.com/photo.webp",
  scorecardImgUrl: "https://example.com/scorecard.webp",
};

const INVALID_DETAILS =
  "Some of these details couldn't be used. Check that every yardage and hole detail is a number, and that you haven't matched a Tee twice or matched one you excluded, then try again.";

beforeEach(() => {
  vi.resetAllMocks();
  // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
  getSession.mockResolvedValue({ user: { id: "p1" } });
  storedPlayers.mockResolvedValue([{ id: "p1" }]);
});

it.each([
  [
    "active_import_conflict",
    "This Course already has a scorecard import waiting to be finished. If it's yours, open it from the Courses page to finish or cancel it. If not, ask a Platform Admin.",
  ],
  ["course_locked", COURSE_LOCKED_ERROR],
  [
    "forbidden",
    "You don't have access to do this. Ask a Platform Admin, or the Player who created the Course or started the import.",
  ],
  [
    "invalid_input",
    "A Course needs a scorecard photo, and a name with at least one number or letter from A to Z. Check both and try again.",
  ],
  ["invalid_resolution", INVALID_DETAILS],
  [
    "missing_or_expired_import",
    "This import was cancelled or has expired. Start again with your scorecard photo.",
  ],
  [
    "revision_conflict",
    "This import changed since you opened it. Reload the page to see the latest, then try again.",
  ],
  [
    "target_exists",
    "A Course with this name, or one very like it, already exists. Look for it on the Courses page, or use a different name.",
  ],
  [
    "target_missing",
    "This Course no longer exists. Go to the Courses page to pick another or create it again.",
  ],
])("explains %s in a sentence", async (reason, error) => {
  start.mockResolvedValue({ outcome: "rejected", reason });

  expect(await startCourseScorecardImport(values)).toEqual({
    outcome: "rejected",
    error,
  });
});

it("explains a yardage that isn't a number in a sentence", async () => {
  expect(
    await continueCourseScorecardImport({
      importId: "import-1",
      expectedRevision: 1,
      corrections: { tees: { "tee:0": { yardages: [NaN] } } },
    }),
  ).toEqual({ outcome: "rejected", error: INVALID_DETAILS });
});

it("asks a signed-out Player to sign in", async () => {
  getSession.mockResolvedValue(null);

  expect(await startCourseScorecardImport(values)).toEqual({
    outcome: "rejected",
    error: "You must be signed in.",
  });
  expect(start).not.toHaveBeenCalled();
});
