---
status: open
issue: 553
first-seen: 2026-12-11
last-seen: 2026-12-14
runs:
  - 48876837204/1
  - 48878624756/1
  - 49180849222/1
  - 49181706669/1
---

# PR bodies claim behaviour that nothing tested

## What goes wrong

An implement run writes a claim about behaviour into the PR body: how main behaved, or what a user sees after the change. No test or check backs it, and the claim is wrong. Review catches it only by reading code closely. Twice now a review asked for a standard requiring such claims to be backed (a Review Agent Rule Request).

## Evidence

- [48876837204/1](https://github.com/MattPereira/open-caddie/actions/runs/48876837204/attempts/1), implement of #454: the PR body said a malformed resolution got "the same string the importer already returned". Main had behaved differently for a NaN yardage.
- [48878624756/1](https://github.com/MattPereira/open-caddie/actions/runs/48878624756/attempts/1), review of PR #458: checked that claim against main, found it false, and listed a rule that such claims be backed by a test or a check of main.
- [49180849222/1](https://github.com/MattPereira/open-caddie/actions/runs/49180849222/attempts/1), implement of #347: under "Left out on purpose", the PR body said a Guest who picks a listed Tournament gets the existing "You already have a round" error. No test covered it. The new membership check ran first, so the Guest got "Only Club Members…" instead.
- [49181706669/1](https://github.com/MattPereira/open-caddie/actions/runs/49181706669/attempts/1), review of PR #545: found the false claim by reading the order of the checks, fixed the order test-first, and listed a rule that a PR body's claim about a user-visible error be backed by a test.

## Suspected cause

The `pr` skill asks for before/after evidence of the main change. Nothing covers the side claims in the summary or the "left out" notes, so the agent writes them from what it expects the code to do.

## Fix

In the `pr` skill: every claim about behaviour (on main or after the change) names the test or command that shows it, or it is cut. The review prompt could add: check each claim in the PR body against a test.
