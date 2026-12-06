import { defineConfig } from "vitest/config";
import base from "./vitest.config";

// Stryker's vitest runner has no project filter. Keep the `unit` project, plus
// the `integration` project narrowed to the files `scripts/test/mutate-diff.ts`
// names in MUTATION_INTEGRATION_TESTS: the changed modules' integration tests.
// With none named, the run needs no Postgres.
const integrationTests =
  process.env.MUTATION_INTEGRATION_TESTS?.split(",").filter(Boolean) ?? [];

export default defineConfig({
  ...base,
  test: {
    ...base.test,
    projects: base.test?.projects?.flatMap((project) => {
      if (typeof project !== "object" || !("test" in project)) return [];
      const name = project.test?.name;
      if (name === "unit") return [project];
      if (name === "integration" && integrationTests.length) {
        return [
          { ...project, test: { ...project.test, include: integrationTests } },
        ];
      }
      return [];
    }),
  },
});
