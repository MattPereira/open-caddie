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
  `@/test/mocks/blob`, `auth` from `@/test/mocks/auth`) to configure and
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
