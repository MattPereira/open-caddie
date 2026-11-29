import { defineConfig } from "vitest/config";
import base from "./vitest.config";

// Stryker's vitest runner has no project filter. Keep the `unit` project, plus
// the `db` project narrowed to the files `scripts/test/mutate-diff.ts` names in
// MUTATION_DB_TESTS: the changed modules' own db tests. With none named, the
// run needs no Postgres.
const dbTests = process.env.MUTATION_DB_TESTS?.split(",").filter(Boolean) ?? [];

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    projects: base.test?.projects?.flatMap((project) => {
      if (typeof project !== "object" || !("test" in project)) return [];
      const name = project.test?.name;
      if (name === "unit") return [project];
      if (name === "db" && dbTests.length) {
        return [{ ...project, test: { ...project.test, include: dbTests } }];
      }
      return [];
    }),
  },
});
