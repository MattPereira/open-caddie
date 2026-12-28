import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { configDefaults, defineConfig } from "vitest/config";

const fileEnv: Record<string, string> = {};
loadEnv({ path: ".env.test", processEnv: fileEnv, quiet: true });
const env = { ...fileEnv, ...definedEnv() };

function definedEnv() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

const INTEGRATION_TESTS = "**/*.integration.test.ts";
const EXCLUDE = [
  ...configDefaults.exclude,
  ".claude/worktrees/**",
  ".stryker-tmp/**",
  "e2e/**",
];

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src/", import.meta.url)) },
  },
  test: {
    exclude: EXCLUDE,
    teardownTimeout: 60_000,
    coverage: {
      include: [
        "src/**/*.{ts,tsx}",
        "scripts/seed/**/*.ts",
        "scripts/dev/**/*.ts",
      ],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          env,
          setupFiles: [
            "./src/test/setup.ts",
            "./src/test/unset-auth-env.ts",
            "./src/test/unset-database-env.ts",
          ],
          exclude: [...EXCLUDE, INTEGRATION_TESTS],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: [INTEGRATION_TESTS],
          env: {
            ...env,
            TEST_DATABASE_RUN_ID: randomBytes(16).toString("hex"),
            TEST_DATABASE_OWNER_PID: String(process.pid),
            ...(env.TEST_DATABASE_URL && {
              DATABASE_URL: env.TEST_DATABASE_URL,
            }),
            DATABASE_DRIVER: "node-postgres",
            AUTH_GOOGLE_ID: "integration-test-google-client",
            AUTH_GOOGLE_SECRET: "integration-test-google-secret",
          },
          globalSetup: ["./src/test/db/global-setup.ts"],
          setupFiles: [
            "./src/test/setup.ts",
            "./src/test/unset-auth-env.ts",
            "./src/test/mocks/setup.ts",
            "./src/test/db/setup.ts",
          ],
          isolate: false,
          mockReset: true,
          restoreMocks: true,
          unstubEnvs: true,
          unstubGlobals: true,
          tags: [
            {
              name: "keeps-rows",
              description:
                "Reset the database only before the file's first test (src/test/db/setup.ts)",
            },
          ],
        },
      },
    ],
  },
});
