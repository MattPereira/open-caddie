import { describe, expect, it } from "vitest";

import type { CourseForEdit } from "@/modules/courses/server";
import {
  sumPars,
  sumYardages,
  toFormValues,
  toNumberInputValue,
} from "./course-form-values";

const course = {
  id: 1,
  handle: "pebble",
  name: "Pebble",
  imgUrl: null,
  scorecardImgUrl: "https://blob/scorecard.jpg",
  holes: [
    { hole: 1, par: 4, handicap: 7 },
    { hole: 18, par: 5, handicap: 18 },
  ],
  tees: [
    {
      id: "tee-1",
      name: "Blue",
      color: null,
      rating: 72.1,
      slope: 130,
      sortOrder: 0,
      yardages: [380, null, 410],
    },
  ],
} as unknown as CourseForEdit;

describe("toFormValues", () => {
  const values = toFormValues(course);

  it("turns missing images and tee colors into empty strings", () => {
    expect(values.imgUrl).toBe("");
    expect(values.scorecardImgUrl).toBe("https://blob/scorecard.jpg");
    expect(values.tees[0].color).toBe("");
    expect(
      toFormValues({ ...course, scorecardImgUrl: null }).scorecardImgUrl,
    ).toBe("");
  });

  it("lists all 18 holes, blank where the course has none", () => {
    expect(values.holes).toHaveLength(18);
    expect(values.holes[0]).toEqual({ hole: 1, par: 4, handicap: 7 });
    expect(values.holes[1]).toEqual({ hole: 2, par: "", handicap: "" });
    expect(values.holes[17]).toEqual({ hole: 18, par: 5, handicap: 18 });
  });

  it("pads a tee's yardages to 18, blank where missing", () => {
    const { yardages, ...tee } = values.tees[0];
    expect(tee).toEqual({
      id: "tee-1",
      name: "Blue",
      color: "",
      rating: 72.1,
      slope: 130,
      sortOrder: 0,
    });
    expect(yardages).toHaveLength(18);
    expect(yardages.slice(0, 4)).toEqual([380, "", 410, ""]);
  });
});

describe("sumPars", () => {
  it("adds the pars in the range, skipping blanks", () => {
    const holes = [
      { hole: 1, par: 4 as const, handicap: "" as const },
      { hole: 2, par: "" as const, handicap: "" as const },
      { hole: 3, par: 3 as const, handicap: "" as const },
      { hole: 4, par: 5 as const, handicap: "" as const },
    ];
    expect(sumPars(holes, 0, 3)).toBe(7);
    expect(sumPars(holes, 3, 18)).toBe(5);
  });
});

describe("sumYardages", () => {
  it("adds the yardages in the range, skipping blanks", () => {
    expect(sumYardages([100, "", 200, 300], 0, 3)).toBe(300);
    expect(sumYardages([100, "", 200, 300], 3, 18)).toBe(300);
  });

  it("is zero for a tee with no yardages yet", () => {
    expect(sumYardages(undefined, 0, 9)).toBe(0);
  });
});

describe("toNumberInputValue", () => {
  it("keeps numbers and blanks as they are", () => {
    expect(toNumberInputValue(0)).toBe(0);
    expect(toNumberInputValue("")).toBe("");
  });
});
