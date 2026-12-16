---
name: comment-audit
description: Sweep every comment out of the given paths, take them off the #435 ratchet, and open a PR.
disable-model-invocation: true
---

# Comment audit

`/comment-audit <path>...` sweeps the comments out of one or more paths anywhere in the repo and opens a ready PR. JS and TS files have no comments outside vendored code (`local/no-comments`, see CODING_STANDARDS.md). The **ratchet** is the last override in `.oxlintrc.json`: the files that still have comments, with the rule off. Each sweep shrinks it.

A sweep deletes comments and, at most, renames: behaviour stays the same and no hack gets fixed, so there is nothing to build test-first. Only JS and TS are in scope. `.sql`, `.css`, `.sh`, YAML and JSONC comments stay, because oxlint never parses them.

## Categories

Sort every comment into one of these:

- **Tautology**: repeats what the code already says.
- **Stale**: describes code or behaviour that is no longer true.
- **Excuse**: explains away a hack, such as a workaround, a TODO or "for now".
- **Unenforced Invariant**: a rule a credible change would break silently, and that no existing guard (a test, type, constraint, lint or boundary rule (depcruise), ADR or interface doc (JSDoc)) already catches or states, such as "expects the email already lowercased", "must change with HOLE_COUNT", "may be stale, use X instead", or a test's "written last-to-first so ordering comes from the read".
- **Rationale**: a fact about the outside world or a design choice the code cannot express, such as "iPadOS reports itself as a Mac" or "container queries, not viewport breakpoints".

A tool directive (`oxlint-disable*` with its `-- reason`, `@vitest-environment`, `@ts-expect-error`, `@ts-check`, `@ts-nocheck`) is not a comment here, and neither is an `@internal <reason>`: its reason stays. Nor is a JSDoc block holding only type tags (`@type`, `@typedef`, `@param {T} name`, `@returns {T}`, `@template`, `@import`), which tsc reads in plain JS. Leave them alone, but sort any description in a type-tag block, such as a `@param`'s, like any other comment.

## 1. Take the paths off the ratchet

Check that you're in your own worktree on a branch made from `origin/main` (`git status -sb`). Then delete every ratchet entry under the given paths. Entries escape `[` and `]` as `\\[` and `\\]`. If the list ends up empty, delete the whole override block.

Run `pnpm lint`. Its `local/no-comments` errors are your worklist.

Done when the paths are off the ratchet and you have the full worklist.

## 2. Sort and delete

Work the worklist file by file. Give each comment its category, then:

- **Tautology** or **Stale**: delete it.
- **Excuse**: delete it, and file a `needs-triage` issue that names the hack and its file, following `docs/agents/issue-tracker.md`. Leave the hack itself alone.
- **Unenforced Invariant**: first check that the comment's premise still holds; if not, it is Stale. Then search for each kind of guard. If one covers the rule, it is Tautology or Rationale. Otherwise delete it, and file a `needs-triage` issue labelled `unenforced-invariant` and titled by the change that would enforce the rule. Its body names the rule, its file, how code could enforce it, and the guards you checked, following `docs/agents/issue-tracker.md`. Put the comment's text in the issue body.
- **Rationale**: delete it, and move its why to the most specific place an agent working in that area will read. Take the first that fits:
  1. A name: rename the function, variable or test title so it carries the why, only when the rename changes no behaviour.
  2. The nearest doc an agent already reads in that area: the module README, the skill that owns the tooling (for a skill's own script, its `SKILL.md`), or `CODING_STANDARDS.md`. Add it only when it reads as a durable fact about that area.
  3. A description field the tool itself shows: a depcruise rule's `comment`, a lint rule's `meta.docs.description` or message, or a test title.
  4. Otherwise, the commit message.

  If the why is hard to reverse, surprising without context, and the result of a real trade-off, it clears the ADR bar. Put its why in the commit message, and file a `needs-triage` issue labelled `adr-candidate` and titled `Decide on an ADR for <decision>` that says why it is hard to reverse, surprising and a real trade-off, following `docs/agents/issue-tracker.md`. Put the comment's text in the issue body. The human decides on the ADR.

Remove any JSX `{/* */}` wrapper and any blank line the deletion leaves behind. Change no code beyond a Rationale rename.

Done when `pnpm lint` is green and every comment on the worklist is accounted for.

## 3. Verify

Run `pnpm format`, then the automated checks and mutation testing in AGENTS.md, in order.

Done when every check passes and every surviving mutant is accounted for.

## 4. Open the PR

Commit. The message body holds the why of every Rationale that went to the commit message, one line each, prefixed with its file. Push and open a ready PR titled `Comment audit: <paths>` (e.g. `Comment audit: src/db`, or for modules `Comment audit: courses, players`), with the body written by the `pr` skill. Include "Part of #435", or "Closes #435" if you deleted the ratchet block. Add a `## Comments removed` section with:

- Lines removed under the given paths: `git diff --numstat origin/main...HEAD -- <path>... | awk '{a += $1; d += $2} END {print "+" a, "-" d}'`.
- The count in each category, with Unenforced Invariant and Rationale counted separately.
- Where the Rationales went: the count per destination (name, doc, description field, commit message).
- The issues filed, grouped by category (Excuse, Unenforced Invariant), and `ADR candidates filed: #n`.

Then run `gh pr checks <pr> --watch` and fix whatever goes red.

Done when the PR is open, ready, and CI is green.
