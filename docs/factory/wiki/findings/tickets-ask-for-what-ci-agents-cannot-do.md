---
status: open
issue: 465
first-seen: 2026-12-09
last-seen: 2026-12-11
runs:
  - 47751433809/1
  - 48882987961/1
---

# Tickets ask for work a CI agent cannot do

## What goes wrong

A ticket's done-when names something the CI agent working it isn't allowed or able to do. The agent either works around it or leaves it undone, and the ticket's literal ask goes unmet.

## Evidence

- [47751433809/1](https://github.com/MattPereira/open-caddie/actions/runs/47751433809/attempts/1), review of PR #405: the ticket asked for a query against a copy of prod. The review environment only has the seed, so the review listed a request that tickets accept the seed.
- [48882987961/1](https://github.com/MattPereira/open-caddie/actions/runs/48882987961/attempts/1), implement of #456: the ticket asked for a new `ci.yml` step. The implement prompt says to leave `.github/` untouched, so the agent chained the check into `pnpm lint` instead and flagged the gap in the PR body.

## Suspected cause

Whoever writes the ticket (triage or explore) doesn't know the CI agents' limits: no `.github/` edits, no prod data.

## Fix

Rejected: #465 was closed as not planned on 2026-12-12, with no reason given. Not seen again in the 2026-12-14 Retro.

2026-12-14: reopened. The maintainer reopened #465, which is open again, and its fix PR #558 was closed unmerged on 2026-12-14 at the maintainer's request.

Name those limits where tickets get written (the triage and explore guidance), so a ticket either stays inside them or splits the out-of-bounds part into a human task.
