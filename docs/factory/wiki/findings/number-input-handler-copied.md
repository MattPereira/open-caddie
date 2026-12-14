---
status: fixed
issue: 464
first-seen: 2026-12-11
last-seen: 2026-12-11
runs:
  - 48883668783/1
---

# The number-input handler is copied across forms

## What goes wrong

Each number field turns an empty input into a form value with its own inline `e.target.value === "" ? "" : Number(e.target.value)`. On main that expression appears 16 times in 7 files under `src/app` and `src/components/features`, and the split of `course-form.tsx` carried it into two more files. A review asked for a rule naming one shared number-input field (a Review Agent Rule Request). Main already breaks it, so this is a Finding from its first sighting.

## Evidence

- [48883668783/1](https://github.com/MattPereira/open-caddie/actions/runs/48883668783/attempts/1), review of PR #462: found the handler copied into the new scorecard table and tee card files. It had no standard to cite, so it listed the rule rather than fixing it.

## Suspected cause

No shared number-input field exists, so each form writes its own, and copies spread whenever a form is split.

## Fix

Fixed by #467 (merged 2026-12-12): a shared `NumberInput` replaces the inline handler, and `CODING_STANDARDS.md` names it. The 4 remaining matches on main are left on purpose: 3 `<select>` pickers and the season `startNext` logic. None of the 2026-12-14 Retro's PRs re-inlined the handler.

Extract one number-input field (or `onChange` helper) and move the 16 sites onto it. If agents keep re-inlining it, add a lint rule.
