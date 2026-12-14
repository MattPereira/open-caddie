import { writeFileSync } from "node:fs";

import { requireLocalDatabase } from "./local";
import { formatSeededRoutes, seedRoutesFile } from "./world/routes";

requireLocalDatabase();

const { seedWorld } = await import("./world");
const routes = formatSeededRoutes(await seedWorld());
const routesFile = seedRoutesFile(process.env);
writeFileSync(routesFile, routes);
console.log(`Seeded the database. Its pages, also in ${routesFile}:\n`);
console.log(routes);
process.exit(0);
