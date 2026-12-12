---
name: test-audit
description: Audit one unit's tests against a mutation baseline, then cut the low-value ones and open a PR.
disable-model-invocation: true
---

# Test audit

`/test-audit <unit>` grades every test in one **audit unit**, applies the verdicts, and opens a ready PR. You decide every mark; the human reviews the PR and flags anything to keep.

An audit unit is one deep module (`src/modules/<name>`) or one shared area: `src/lib`, `src/db`, `src/app` or `src/components`. E2E Playwright specs are out of scope.

## Terms

- **Ledger**: your worksheet for the run, at `reports/test-audit/<unit>/ledger.md` (gitignored). One row per test declaration, shared test helper and surviving mutant, each with a mark and one line of evidence. It makes you judge every test, not only the obvious ones. It never leaves your machine: the PR carries a summary.
- **Keeper**: the test that owns a contract after the cut. A consolidated or deleted test names its keeper, which must assert everything the removed test proved.
- **Seam**: an export tagged `@internal` whose stated reason is a test the ledger deletes or consolidates. The rule for `@internal` lives in [src/modules/README.md](../../../src/modules/README.md) ("Production code is the caller that counts"); apply it, don't restate it.

## What a good test is

It asserts observable behavior at a module's entry points, it goes red for a credible regression, and it survives behavior-preserving refactors. Judge a test by its assertions, never its name. Integration tests follow [src/test/README.md](../../../src/test/README.md).

### Authoring gate

Before you add or change any test, answer:

1. Which observable behavior or invariant does it protect?
2. Which credible regression makes it fail?
3. Does the existing suite already catch that regression? If so, extend the keeper instead of adding a test.
4. Does it need an export, flag or hook that production never calls? Then test through what production calls.

### Junk patterns

Look for these in every test you read:

- **Vacuous assertions**: no assertion, a self-comparison, an expected value computed by the code under test, a bare `toThrow()`, or a negative control that stays green with its guard removed.
- **Coincidental fixtures**: fixtures that already match the expected result, such as ids inserted in the expected sort order.
- **Overpromising names**: a name that claims behavior the inputs or assertions never exercise.
- **Duplicate proof**: a contract already proven at the same or a stronger boundary.
- **Misplaced unit tests**: a `*.test.ts` that imports the server entry point, fakes env vars, or re-mocks a module the integration setup already mocks. Its contract belongs in an integration test.
- **Call-shape assertions**: asserting which functions were called with what, or a mock that supplies the behavior being asserted.

### Retention bar

Keep a test that is the independent proof of a contract in any of these, even when it looks slow, static or redundant: authorization and access, scoring/handicap/standings math, scorecard import, migrations and schema, an ADR invariant, a custom lint rule, the test harness itself.

A test that fails at baseline is a bug report: file it and keep the test.

## Workflow

### 1. Branch

`git fetch origin`, then create the branch in its own Orca worktree, never the main checkout, and work from the `path` it prints:

```bash
orca worktree create --name test-audit-<unit> --branch test-audit/<unit> --base-branch origin/main --json
```

Done when `git status -sb` in the worktree shows the new branch, clean, at `origin/main`, and `.env.test` is present.

### 2. Baseline

Run the unit's tests, then grade every line of the unit and save the report, since later runs overwrite it:

```bash
pnpm vitest run <unit path>
pnpm test:mutation <unit path>
mkdir -p reports/test-audit/<unit>
cp reports/mutation/mutation.json reports/test-audit/<unit>/baseline.json
node .agents/skills/test-audit/survivors.mjs reports/test-audit/<unit>/baseline.json <unit path> | LC_ALL=C sort > reports/test-audit/<unit>/baseline.tsv
```

Count mutants by status for files under the unit path only. `pnpm test:mutation` skips most of `src/app` and `src/components` (see `TESTED_ROOTS` in `scripts/test/mutate-diff.ts`): note the ungraded files and judge their tests by reading alone.

Done when the ledger header holds the `origin/main` SHA, the per-status mutant counts, and every test file's pass/fail state.

### 3. Read

Read every test file in the unit in full, including `it.each` tables and shared helpers. For each, read the production owner it exercises, the module's entry points (`index.ts`, `server.ts`), and the owner's callers outside the unit. Before marking a test C or D, read its history (`git log -L` or `git log --follow`) for the bug it was written for.

Done when every test declaration and shared helper in the unit has a row in the ledger.

### 4. Ledger

Fill the ledger from [references/ledger.md](references/ledger.md).

1. Mark every test row R, F, C or D with its evidence. An `it.each` is one row unless its cases need different marks.
2. Make a keeper pass over the marks: for each contract proven more than once, name one keeper, preferring the real boundary (an integration test at the entry point) over a mocked collaborator. Correct any mark this pass shows was wrong.
3. Mark every Survived/NoCoverage row in `baseline.tsv` kill, accept or follow-up.
4. List the unit's `@internal` exports and mark each one a seam or not, with the reason it stays.

Done when every row has a mark and an evidence line, every line of `baseline.tsv` has a mutant row, and every C and D names a keeper that asserts what it proved.

### 5. File issues

File each baseline failure as a bug, and each follow-up mutant as its own issue, with `gh issue create --label needs-triage`. Put the issue number in its ledger row.

Done when every baseline failure and follow-up row has an issue number.

### 6. Cut

Apply the ledger in this order, under the authoring gate:

1. **C**: carry each assertion into its keeper, then delete the test.
2. **D**: delete the test.
3. **F** and **kill**: strengthen an existing test until it asserts the contract or kills the mutant. Add a test only when no existing test owns that contract.
4. **accept**: add `// Stryker disable next-line <mutator>: <reason>` above the mutated line. The reason says why the mutant is equivalent or the behavior is unspecified.
5. **Seams**: delete the export, and its `lib/` declaration if nothing else uses it.
6. Run `pnpm lint:deadcode` and delete the fixtures and helpers the cut orphaned.

When applying a row shows its mark was wrong, change the row and its evidence before moving on.

Done when every ledger row is applied and `pnpm vitest run <unit path>` passes.

### 7. Prove

Rerun mutation and compare against the baseline:

```bash
pnpm test:mutation <unit path>
node .agents/skills/test-audit/survivors.mjs reports/mutation/mutation.json <unit path> | LC_ALL=C sort > reports/test-audit/<unit>/after.tsv
LC_ALL=C comm -13 reports/test-audit/<unit>/baseline.tsv reports/test-audit/<unit>/after.tsv
```

`comm` prints every survivor the baseline lacks, matched by file, mutator, original source and replacement so moved lines still match. Each one is a contract that lost its only proof: restore that proof in a keeper and rerun.

Then run the verification checks in AGENTS.md in order, and call the Skill tool with `code-review` on the branch against `origin/main`. Fix what it raises and rerun the checks.

Done when `comm` prints nothing, `pnpm lint:deadcode` is clean, every AGENTS.md check passes, and the review has nothing left open.

### 8. PR

Commit, push, and open a ready PR. Write the body with the `pr` skill, and add a `## Test audit` section:

- Mutants before → after, by status, counted under the unit path.
- Test and production LOC changes, counted separately: `git diff --numstat origin/main...HEAD | awk '{t = ($3 ~ /(\/tests\/|\.test\.tsx?$|^src\/test\/)/) ? "test" : "production"; a[t] += $1; d[t] += $2} END {for (t in a) print t, "+" a[t], "-" d[t]}'`
- Seams removed.
- Each F, C and D test, with its evidence line.
- Accepted mutants with their reasons, and the issues filed.

Retained tests and kill rows stay in the ledger.

Done when the PR is open, ready for review, and its checks are green.
