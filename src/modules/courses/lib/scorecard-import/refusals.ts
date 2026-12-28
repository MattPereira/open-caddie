import { COURSE_LOCKED_ERROR } from "../course-locked";

export type ImportRefusalReason =
  | "active_import_conflict"
  | "course_locked"
  | "forbidden"
  | "invalid_input"
  | "invalid_resolution"
  | "missing_or_expired_import"
  | "revision_conflict"
  | "target_exists"
  | "target_missing";

export const COURSE_IMPORT_ERRORS: Record<ImportRefusalReason, string> = {
  active_import_conflict:
    "This Course already has a scorecard import waiting to be finished. If it's yours, open it from the Courses page to finish or cancel it. If not, ask a Platform Admin.",
  course_locked: COURSE_LOCKED_ERROR,
  forbidden:
    "You don't have access to do this. Ask a Platform Admin, or the Player who created the Course or started the import.",
  invalid_input:
    "A Course needs a scorecard photo, and a name with at least one number or letter from A to Z. Check both and try again.",
  invalid_resolution:
    "Some of these details couldn't be used. Check that every yardage and hole detail is a number, and that you haven't matched a Tee twice or matched one you excluded, then try again.",
  missing_or_expired_import:
    "This import was cancelled or has expired. Start again with your scorecard photo.",
  revision_conflict:
    "This import changed since you opened it. Reload the page to see the latest, then try again.",
  target_exists:
    "A Course with this name, or one very like it, already exists. Look for it on the Courses page, or use a different name.",
  target_missing:
    "This Course no longer exists. Go to the Courses page to pick another or create it again.",
};
