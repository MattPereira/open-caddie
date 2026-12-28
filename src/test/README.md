# Integration tests share modules

The integration project runs with `isolate: false`: the files a worker runs
share one module cache, so each module loads once per worker rather than once
per file. Re-importing per file took as long as running the tests. Setting
`isolate: true` again in `vitest.config.ts` undoes it without touching a test.

The cost is that state carries from one file into the next on the same worker,
and a module mock declared in a test file is order-dependent: it has no effect
if an earlier file already loaded the real module. So:

- **Module mocks live in `src/test/mocks/setup.ts`**, in place for every
  integration file. Tests import the shared handle (`del` from
  `@/test/mocks/blob`, `getSession` from `@/test/mocks/auth`) to configure and
  assert on it. The `local/no-integration-module-mock` lint rule rejects
  `vi.mock`, `vi.doMock`, `vi.unmock` and `vi.doUnmock` in a
  `*.integration.test.ts` file.
- **Spies and stubs need no cleanup.** The project config resets mocks,
  restores `vi.spyOn` spies and undoes `vi.stubEnv` and `vi.stubGlobal` before
  each test, so skip the `afterEach`. Set globals through `vi.stubGlobal`, not
  by assignment, so they reset too.
- **Set up spies, stubs and mock behaviour in `beforeEach` or the test, never
  `beforeAll`.** The reset runs before every test, so it undoes them before the
  first one.
- **Fake a failure without mocking a module**: use a fault from
  `src/test/db/faults.ts` (`failSelects`, `failCourseHoleInserts`).
- **Nothing else resets between files.** Fake timers, direct assignments to
  `globalThis` or `process.env`, and mutated module-level state leak into
  whatever file runs next. A test that passes alone but fails in the full run
  is usually one of these.

Sharing is safe because app code holds no state across calls: React `cache()`
does nothing outside a React server render, and nothing caches across requests
([ADR 0009](../../docs/adr/0009-no-cross-request-caching.md)). Adopting Cache
Components or a module-level memo would break that.

Unit tests (`*.test.ts`) keep per-file isolation and may mock modules
themselves.

## Resetting the database

`src/test/db/setup.ts` empties every app table with `DELETE` and `setval`,
not `TRUNCATE`. `TRUNCATE` gives every table, index and sequence a new file
that the next checkpoint fsyncs, and hundreds of tests' worth made the
`DROP DATABASE` at teardown wait 30s or more. Tables come from the catalog, so
a new one needs no upkeep, and drizzle's migrations schema survives. The reset
runs as the `replica` role so foreign-key triggers don't fire and table order
doesn't matter; that needs a superuser, which local and CI Postgres both
connect as.

Every `pg` connection the test setup opens comes from `connectTestClient` in
`src/test/db/databases.ts`, which refuses a non-local host before
`CREATE/DROP DATABASE` can run. The `local/no-raw-test-client` lint rule
rejects `new Client(...)` and `new Pool(...)` anywhere else under `src/test/`.

## server-only

`src/test/setup.ts` mocks `server-only` for every test, because it throws
unless resolved with Next's `react-server` condition, which vitest doesn't
set. The Next build and the depcruise `index-runs-anywhere` rule own the
client/server boundary, so tests don't check it.

## Variables the agent workflows set

The agent workflows set auth and database variables for the running app. CI's
Unit job sets none of them and its Integration job only `TEST_DATABASE_URL`, so
a test that needs a missing one would pass in an agent run and fail on CI.
Setup files delete them, so it fails everywhere:

- **`src/test/unset-auth-env.ts`**, in every test, deletes `AUTH_URL` and
  `AUTH_SECRET`. With `AUTH_URL` set, Better Auth has a fixed base URL, which
  hides a direct `auth.api` call that forgets its request's headers.
- **`src/test/unset-database-env.ts`**, in unit tests only, deletes
  `DATABASE_URL`, `TEST_DATABASE_URL` and `DATABASE_DRIVER`. Integration tests
  need them to reach their per-worker databases.

A test that needs one of these sets its own value, e.g. with `vi.stubEnv`.
When a workflow adds a variable the tests could come to depend on, delete it in
one of these files and add it to `src/test/unset-env.test.ts`.
