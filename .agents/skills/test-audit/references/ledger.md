# Ledger template

Copy this into `reports/test-audit/<unit>/ledger.md` and fill every row. Locations are `file:line`, relative to the repo root.

```markdown
# Test audit: <unit>

Baseline: `<origin/main SHA>`, <date>
Mutants under <unit path>: <n> Killed, <n> Timeout, <n> Survived, <n> NoCoverage, <n> other
Ungraded files: <files test:mutation skips, or "none">

## Test files

| File | Baseline | Tests |
| ---- | -------- | ----- |
|      | pass     |       |

## Section 1: tests

| Location | Test | Mark | Evidence |
| -------- | ---- | ---- | -------- |
|          |      |      |          |

### Shared helpers

| Location | Helper | Mark | Evidence |
| -------- | ------ | ---- | -------- |
|          |        |      |          |

## Section 2: mutants

| Location | Mutator: original → replacement | Mark | Evidence |
| -------- | ------------------------------- | ---- | -------- |
|          |                                 |      |          |

## Seams

| Export | `@internal` reason | Seam? | Evidence |
| ------ | ------------------ | ----- | -------- |
|        |                    |       |          |

## Issues filed

- #<n>: <baseline failure or follow-up>
```

## Marks

Tests and helpers:

- **R** (retain): name the contract and the regression it catches.
- **F** (fix): keep the contract, say how the assertion is weak.
- **C** (consolidate): name the keeper that absorbs the assertion.
- **D** (delete): name the proof that remains, or why no contract exists.

A helper copied across test files is C, with the module's shared fixture as keeper.

Mutants, one row per line of `baseline.tsv`:

- **kill**: name the test you will strengthen to kill it.
- **accept**: say why the mutant is equivalent or the behavior is unspecified. The PR's Test audit section lists it with this reason, unless the mutant is in unreachable code you delete.
- **follow-up**: name the missing harness piece, such as a fault helper in `src/test/db/faults.ts`, and file it.
