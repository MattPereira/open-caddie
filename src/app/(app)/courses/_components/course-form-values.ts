import { HOLE_COUNT } from "@/modules/courses";
import type { CourseForEdit, CourseForEditTee } from "@/modules/courses/server";

import type { CourseFormValues, TeeFormValues } from "../schema";

const defaultHoles: CourseFormValues["holes"] = Array.from(
  { length: HOLE_COUNT },
  (_, index) => ({
    hole: index + 1,
    par: "" as const,
    handicap: "" as const,
  }),
);

function teeToFormValues(tee: CourseForEditTee): TeeFormValues {
  return {
    id: tee.id,
    name: tee.name,
    color: tee.color ?? "",
    rating: tee.rating,
    slope: tee.slope,
    sortOrder: tee.sortOrder,
    yardages: Array.from({ length: HOLE_COUNT }, (_, index) => {
      const value = tee.yardages[index];
      return value == null ? ("" as const) : value;
    }),
  };
}

export function toFormValues(course: CourseForEdit): CourseFormValues {
  const holesByNumber = new Map(course.holes.map((h) => [h.hole, h]));

  return {
    handle: course.handle,
    name: course.name,
    imgUrl: course.imgUrl ?? "",
    scorecardImgUrl: course.scorecardImgUrl ?? "",
    tees: course.tees.map(teeToFormValues),
    holes: defaultHoles.map((hole) => {
      const existing = holesByNumber.get(hole.hole);
      return {
        hole: hole.hole,
        par: existing?.par ?? "",
        handicap: existing?.handicap ?? "",
      };
    }),
  };
}

export function toNumberInputValue(value: number | "") {
  return value === "" ? "" : value;
}

export function sumPars(
  holes: CourseFormValues["holes"],
  start: number,
  end: number,
) {
  let total = 0;
  for (let i = start; i < end; i++) {
    const par = holes[i]?.par;
    if (typeof par === "number") total += par;
  }
  return total;
}

export function sumYardages(
  yardages: TeeFormValues["yardages"] | undefined,
  start: number,
  end: number,
) {
  if (!yardages) return 0;
  let total = 0;
  for (let i = start; i < end; i++) {
    const y = yardages[i];
    if (typeof y === "number") total += y;
  }
  return total;
}
