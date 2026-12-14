---
status: open
issue: 554
first-seen: 2026-12-09
last-seen: 2026-12-14
runs:
  - 48444478019/1
  - 49180851594/1
  - 49181747567/1
---

# Bugs agents see on main go unfiled

## What goes wrong

While driving the app, an agent hits a bug that its change didn't cause. It notes the bug as pre-existing, or ignores it, and moves on. Nothing files it, so the next agent hits it again. The Course records dialog's hydration error has now appeared in two runs and still has no issue.

## Evidence

- [48444478019/1](https://github.com/MattPereira/open-caddie/actions/runs/48444478019/attempts/1), implement of #152: the club form wouldn't submit in the browser. The agent called it an unrelated client-side validation failure and left it out of the PR body.
- [49180851594/1](https://github.com/MattPereira/open-caddie/actions/runs/49180851594/attempts/1), implement of #348: the dev overlay showed a hydration error from the Course records dialog on the Tournament page, in both before and after shots. The PR body said it was pre-existing. No issue was filed.
- [49181747567/1](https://github.com/MattPereira/open-caddie/actions/runs/49181747567/attempts/1), review of PR #547: `agent-browser errors` showed the same Course records dialog error. The verdict doesn't mention it.

## Suspected cause

Neither the implement nor the review prompt says what to do with a bug outside the ticket. Disclosing it in a PR body is the most an agent does, and PR bodies aren't triaged.

## Fix

Give agents one place to report such a bug that someone reads, e.g. a "Seen on main" list in the review verdict that the next Retro files as `needs-triage` issues. Also file the Course records dialog hydration error itself.
