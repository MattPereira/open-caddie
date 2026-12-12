---
name: comment-audit
description: Sweep every comment out of the given src/ paths, take them off the #435 ratchet, and open a PR.
disable-model-invocation: true
---

# Comment audit

`/comment-audit <path>...` sweeps the comments out of one or more paths under `src/` and opens a ready PR. `src/` has no comments (`local/no-comments`, see CODING_STANDARDS.md). The **ratchet** is the last override in `.oxlintrc.json`: the files that still have comments, with the rule off. Each sweep shrinks it.

A sweep deletes comments and, at most, renames: behaviour stays the same and no hack gets fixed, so there is nothing to build test-first. Only JS and TS are in scope. `.sql` and `.css` comments stay, because oxlint never parses them.

## Categories

Sort every comment into one of these:

- **Tautology**: repeats what the code already says.
- **Stale**: describes code or behaviour that is no longer true.
- **Excuse**: explains away a hack, such as a workaround, a TODO or "for now".
- **Hidden Rule**: a rule the code, a type, a test or a lint rule could enforce or express, such as "expects the email already lowercased", "must change with HOLE_COUNT", "may be stale, use X instead", or a test's "written last-to-first so ordering comes from the read".
- **Rationale**: a fact about the outside world or a design choice the code cannot express, such as "iPadOS reports itself as a Mac" or "container queries, not viewport breakpoints".

A tool directive (`oxlint-disable*` with its `-- reason`, `@vitest-environment`, `@ts-expect-error`) is not a comment here. Leave it alone. An `@internal <reason>` becomes a bare `/** @internal */`, and its reason gets sorted as a Hidden Rule or a Rationale.

## 1. Take the paths off the ratchet

Check that you're in your own worktree on a branch made from `origin/main` (`git status -sb`). Then delete every ratchet entry under the given paths. Entries escape `[` and `]` as `\\[` and `\\]`. If the list ends up empty, delete the whole override block.

Run `pnpm lint`. Its `local/no-comments` errors are your worklist.

Done when the paths are off the ratchet and you have the full worklist.

## 2. Sort and delete

Work the worklist file by file. Give each comment its category, then:

- **Tautology** or **Stale**: delete it.
- **Excuse**: delete it, and file a `needs-triage` issue that names the hack and its file, following `docs/agents/issue-tracker.md`. Leave the hack itself alone.
- **Hidden Rule**: delete it, and file a `needs-triage` issue that names the rule, its file, and how code could enforce it, following `docs/agents/issue-tracker.md`. Put the comment's text in the issue body.
- **Rationale**: delete it, and move its why to the most specific place an agent working in that area will read. Take the first that fits:
  1. A name: rename the function, variable or test title so it carries the why. If the rename would change behaviour, file it as a Hidden Rule instead.
  2. The area's README (e.g. `src/modules/<name>/README.md`) when the why applies to the whole module.
  3. The skill that owns the tooling (e.g. `database-migrations`, `local-dev`) when the why explains how a script or tool behaves.
  4. `CODING_STANDARDS.md` for a repo-wide convention.
  5. `GLOSSARY.md` for the meaning of a domain term only, in the `domain-modeling` skill's glossary format, with no implementation detail.
  6. An ADR, when the why is hard to reverse, surprising without context, and the result of a real trade-off. Stop and ask the human first, and write one (in `docs/adr/`, following the `domain-modeling` skill's ADR format) only when they say yes.
  7. Otherwise, the commit message.

  A doc edit must read as a durable fact about that area, written in the doc's own voice. When it would read as a comment pasted elsewhere, take the next destination down.

Remove any JSX `{/* */}` wrapper and any blank line the deletion leaves behind. Change no code beyond a Rationale rename.

Done when `pnpm lint` is green and every comment on the worklist is accounted for.

## 3. Verify

Run `pnpm format`, then the verification checks in AGENTS.md, in order.

Done when every check passes.

## 4. Open the PR

Commit. The message body holds the why of every Rationale that went to the commit message, one line each, prefixed with its file. Push and open a ready PR, with the body written by the `pr` skill. Include "Part of #435", or "Closes #435" if you deleted the ratchet block. Add a `## Comments removed` section with:

- Lines removed under `src/`: `git diff --numstat origin/main...HEAD -- src | awk '{a += $1; d += $2} END {print "+" a, "-" d}'`.
- The count in each category, with Hidden Rule and Rationale counted separately.
- Where the Rationales went: the count per destination.
- The issues filed (Excuse and Hidden Rule, each labelled with its category) and any ADRs written.

Then run `gh pr checks <pr> --watch` and fix whatever goes red.

Done when the PR is open, ready, and CI is green.
