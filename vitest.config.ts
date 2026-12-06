import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { configDefaults, defineConfig } from "vitest/config";

// Loaded here, before any worker imports `@/db`, so suites can import it
// statically. Vars already set (CI) win over the file.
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
// Claude Code worktrees and interrupted Stryker runs leave full copies of the
// tree inside the repo. Without this every test file runs once per copy on top
// of the real one, and the extra integration tests exhaust Postgres connections.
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
    // Each worker clones its own database, and the next checkpoint fsyncs every
    // file of every clone. On 32 cores the default ~31 workers made the suite
    // 40s; 8 make it 17s, with 6 no faster and 4 slower.
    maxWorkers: 8,
    // Past this, Vitest exits mid-teardown and leaves the run's databases
    // behind. Each DROP DATABASE forces a checkpoint, which takes seconds while
    // Postgres is busy, and teardown drops one per worker plus the template.
    teardownTimeout: 60_000,
    // next-auth imports `next/server` without an extension, which Node's ESM
    // resolver rejects; inlining lets Vite resolve it.
    server: { deps: { inline: ["next-auth"] } },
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
          setupFiles: ["./src/test/setup.ts"],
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
          },
          globalSetup: ["./src/test/db/global-setup.ts"],
          setupFiles: [
            "./src/test/setup.ts",
            "./src/test/mocks/setup.ts",
            "./src/test/db/setup.ts",
          ],
          // Files on a worker share modules: re-importing them per file cost
          // as long as running the tests. So mocks live in
          // src/test/mocks/setup.ts, not in a file (local/no-integration-module-mock
          // rejects one), and everything a test stubs resets before the next.
          // Rules for test authors: src/test/README.md.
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
