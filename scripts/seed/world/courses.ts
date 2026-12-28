import { required } from "@/lib/required";
import {
  createCourse,
  createCourseScorecardImport,
  getCourseForEdit,
} from "@/modules/courses/server";

import { ok } from "./ok";
import type { PlayerIds } from "./players";
import { COURSE_IMAGES } from "./image-data";

import { COURSE_PLANS, type CoursePlan } from "./course-data";
import type { SeededRoute } from "./routes";

async function seedCreatorlessCourse(adminId: string, plan: CoursePlan) {
  ok(
    await createCourse(adminId, {
      handle: plan.handle,
      name: plan.name,
      imgUrl: COURSE_IMAGES[plan.handle],
      scorecardImgUrl: scorecardImageOf(plan),
      tees: plan.tees.map((tee, sortOrder) => ({ ...tee, sortOrder })),
      holes: plan.pars.map((par, i) => ({
        hole: i + 1,
        par,
        handicap: plan.handicaps[i],
      })),
    }),
    `course ${plan.handle}`,
  );
  return readSeeded(plan);
}

async function seedPlayersCourse(creatorId: string, plan: CoursePlan) {
  const outcome = await createCourseScorecardImport({
    async parseScorecardImage() {
      return {
        scorecard: {
          tees: plan.tees.map((tee) => ({
            ...tee,
            rating: Number(tee.rating),
          })),
          holes: plan.pars.map((par, i) => ({
            hole: i + 1,
            par,
            handicap: plan.handicaps[i],
          })),
        },
        warnings: [],
      };
    },
  }).start({
    actorId: creatorId,
    target: { kind: "new", name: plan.name },
    stagedScorecardImageHandle: scorecardImageOf(plan),
    stagedCourseImageHandle: COURSE_IMAGES[plan.handle] || undefined,
  });
  if (outcome.outcome !== "published") {
    throw new Error(`course ${plan.handle}: ${JSON.stringify(outcome)}`);
  }
  return readSeeded(plan);
}

function scorecardImageOf(plan: CoursePlan) {
  return `/seed/courses/${plan.handle}-scorecard.svg`;
}

async function readSeeded(plan: CoursePlan) {
  const stored = required(
    await getCourseForEdit(plan.handle),
    `course ${plan.handle}`,
  );
  return {
    handle: stored.handle,
    name: plan.name,
    pars: plan.pars,
    parThrees: plan.pars.flatMap((par, i) => (par === 3 ? [i + 1] : [])),
    tee: (name: string) =>
      required(
        stored.tees.find((t) => t.name === name),
        `${plan.handle} ${name} tee`,
      ).id,
  };
}
export type SeededCourse = Awaited<ReturnType<typeof readSeeded>>;

export async function seedCourses(adminId: string, ids: PlayerIds) {
  return {
    pebbleBeach: await seedCreatorlessCourse(adminId, COURSE_PLANS.pebbleBeach),
    sawgrass: await seedCreatorlessCourse(adminId, COURSE_PLANS.sawgrass),
    kapalua: await seedCreatorlessCourse(adminId, COURSE_PLANS.kapalua),
    maunaKea: await seedCreatorlessCourse(adminId, COURSE_PLANS.maunaKea),
    bethpage: await seedPlayersCourse(ids.john, COURSE_PLANS.bethpage),
    lostBallLinks: await seedPlayersCourse(
      ids.panther,
      COURSE_PLANS.lostBallLinks,
    ),
    royalCountyDown: await seedCreatorlessCourse(
      adminId,
      COURSE_PLANS.royalCountyDown,
    ),
  };
}

export async function seedPausedImport(
  creatorId: string,
): Promise<SeededRoute[]> {
  const { pars, handicaps, tees } = COURSE_PLANS.pebbleBeach;
  const name = "Windy Dunes Golf Club";
  const outcome = await createCourseScorecardImport({
    async parseScorecardImage() {
      return {
        scorecard: {
          tees: tees.map(({ name, color, yardages }) => ({
            name,
            color,
            yardages,
          })),
          holes: pars.map((par, i) => ({
            hole: i + 1,
            par,
            handicap: handicaps[i],
          })),
        },
        warnings: [],
      };
    },
  }).start({
    actorId: creatorId,
    target: { kind: "new", name },
    stagedScorecardImageHandle: "/seed/courses/pebble-beach-scorecard.svg",
  });
  if (outcome.outcome !== "paused") {
    throw new Error(`paused import: ${JSON.stringify(outcome)}`);
  }
  return [
    {
      path: `/courses/imports/${outcome.import.id}`,
      shows: `Paused Scorecard Import: ${name}, started by Panther Woods, needs each tee's rating and slope`,
    },
  ];
}

export type SeededCourses = Awaited<ReturnType<typeof seedCourses>>;

export function courseRoutes(courses: SeededCourses): SeededRoute[] {
  const creators: Partial<Record<keyof SeededCourses, string>> = {
    bethpage: "created by John Nightly, locked by other Players' Rounds",
    lostBallLinks: "created by Panther Woods, who can still edit it",
  };
  return (Object.keys(courses) as (keyof SeededCourses)[]).map((key) => ({
    path: `/courses/${courses[key].handle}`,
    shows: `Course: ${courses[key].name}${creators[key] ? `, ${creators[key]}` : ""}`,
  }));
}
