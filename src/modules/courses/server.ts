import "server-only";

export {
  getAllCourses,
  getClosestGreeniesByCourseId,
  getCourseByHandle,
  getCourseForEdit,
  getCoursesWithTees,
  getFewestPuttsRoundsByCourseId,
  getLowestRoundsByCourseId,
  type CourseForEdit,
  type CourseForEditTee,
} from "./lib/reads";
export { COURSE_LOCKED_ERROR, getCourseEditAccess } from "./lib/edit-access";
export { getCourseIdByHandle, isTeeForCourse } from "./lib/tees";
export {
  /** @internal Tests and the seed create Courses through it. */
  createCourse,
  deleteCourse,
  updateCourse,
  type CourseCreateInput,
  type CourseUpdateInput,
} from "./lib/writes";
export { courseScorecardImporter } from "./lib/scorecard-import/production";
export {
  /** @internal Integration tests and the seed inject fakes; production uses `courseScorecardImporter`. */
  createCourseScorecardImport,
  type CourseScorecardImportView,
  type ImportOutcome,
} from "./lib/scorecard-import/workflow";
