import {
  createFirstPlatformAdmin,
  getAllPlayers,
} from "@/modules/players/server";

import { seedHandicapHustlers, seedMulliganMafia } from "./world/clubs";
import { courseRoutes, seedCourses, seedPausedImport } from "./world/courses";
import { seedMatches } from "./world/matches";
import { ok } from "./world/ok";
import { playerRoutes, seedPlayers } from "./world/players";
import type { SeededRoute } from "./world/routes";

export async function seedWorld(): Promise<SeededRoute[]> {
  if ((await getAllPlayers()).length > 0) {
    throw new Error(
      "Refusing to seed: the database already has Players. Seed an empty, migrated database.",
    );
  }

  const adminId = ok(
    await createFirstPlatformAdmin({
      email: "admin@example.com",
      firstName: "Pat",
      lastName: "Admin",
    }),
    "Platform Admin",
  ).id;
  const ids = await seedPlayers(adminId);

  const courses = await seedCourses(adminId, ids);

  return [
    ...(await seedMulliganMafia(adminId, ids, courses)),
    ...(await seedHandicapHustlers(adminId, ids, courses)),
    ...(await seedMatches(adminId, ids, courses)),
    ...playerRoutes(ids),
    ...courseRoutes(courses),
    ...(await seedPausedImport(ids.panther)),
  ];
}
