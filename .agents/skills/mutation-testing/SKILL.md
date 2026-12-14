---
name: mutation-testing
description: Reading a Stryker mutation report from JSON — list the surviving mutants and locate each one in the source. Use after `pnpm test:mutation`, or when asked which mutants survived.
---

# Reading a mutation report

`pnpm test:mutation` mutates only the lines this branch touches: added or changed since the merge base with `origin/main` (or `main`; with neither, only uncommitted changes count), committed, staged or unstaged, or in an untracked file. Name files or directories to skip the diff and grade every line of them: `pnpm test:mutation src/modules/matches/lib`. Only `.ts`/`.tsx` source (not tests or a module's `tests/` fixtures) under `src/modules/`, `src/lib/` or with a `<name>.test.ts(x)` beside it is mutated; the rest of `src/app` and `src/components` is UI that only e2e covers.

It runs the unit tests plus the `*.integration.test.ts` files of each changed module (`src/modules/<name>/tests/`) and any `<name>.integration.test.ts` beside a changed file. Integration tests in other modules do not run, so a survivor that another module's integration test would kill can still appear.

It writes three files below `reports/`, and `.gitignore` excludes all of them. Read the report, not the cache:

- `reports/mutation/mutation.json` — **the report**: the result of the last run, and the file to query.
- `reports/mutation/mutation.html` — the same data, for a human to open in a browser.
- `reports/stryker-incremental.json` — the incremental **cache**. Same shape, but it carries results merged from earlier runs, so a mutant in it may be stale.

Bail is off (`disableBail` in `stryker.conf.mjs`): with it on, Vitest 4.1 can tear a worker down before it reports the failing test, so a killed mutant reads as Survived with 0 tests run, a different set every run (#479).

If Stryker stops with `No tests were executed`, no test imports any of the changed files, so nothing tests them. Write a test first; that is the finding.

## The survivors

Every run, start here:

```bash
jq -r '.files | to_entries[] | .key as $file | .value.mutants[]
       | select(.status == "Survived" or .status == "NoCoverage")
       | "\($file):\(.location.start.line):\(.location.start.column)  \(.mutatorName)  ->  \(.replacement)"' \
  reports/mutation/mutation.json
```

Each line is one change to the source that the suite stayed green through. `replacement` is the mutated code; `location.start` is where it goes, as 1-based line and column. To see the original, read those lines of the file — or slice the copy the report keeps in `.files[<path>].source`.

## The statuses

`status` decides whether a mutant is your problem:

| Status                                    | Meaning                                                             |
| ----------------------------------------- | ------------------------------------------------------------------- |
| `Survived`                                | A test ran the mutated code and passed. **Act on it.**              |
| `NoCoverage`                              | No test ran the mutated code at all. **Act on it.**                 |
| `Killed`, `Timeout`                       | A test caught the change. `statusReason` holds the failure message. |
| `CompileError`, `RuntimeError`, `Ignored` | Stryker could not test the mutant. Not a signal about your tests.   |

Other fields on a mutant: `id`, `killedBy` (test ids), `coveredBy`, `testsCompleted`. Test ids resolve against `.testFiles`.

## Acting on a survivor

A survivor is a review comment on the **test**, not on the implementation: the behaviour changed and the suite did not notice. For each one, either tighten the test until it fails against `replacement`, or state why that behaviour is unspecified and the mutant is accepted.

Done when every `Survived` and `NoCoverage` mutant in the report is accounted for.
