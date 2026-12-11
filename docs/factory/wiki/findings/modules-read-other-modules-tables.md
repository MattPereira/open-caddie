---
status: open
issue: 459
first-seen: 2026-12-09
last-seen: 2026-12-09
runs:
  - 48444367617/1
  - 48445240881/1
---

# Modules query other modules' tables

## What goes wrong

A module reads another module's table directly instead of calling that module's read. Nothing flags it: `src/modules/README.md` enforces how a module is imported (through its entry points) but not whose tables it may touch, and layering in `.dependency-cruiser.cjs` is a commented stub. A storage change in the owning module then breaks modules that never import it. A review asked for the rule (a Review Agent Rule Request), and `tournaments` already breaks it on main, so it is a Finding from its first sighting.

## Evidence

- [48444367617/1](https://github.com/MattPereira/open-caddie/actions/runs/48444367617/attempts/1), implement of #346: the Season Standings Guest filter queried the clubs module's `club_members` table from the seasons module.
- [48445240881/1](https://github.com/MattPereira/open-caddie/actions/runs/48445240881/attempts/1), review of PR #448: moved that lookup behind a clubs read, and listed the missing rule. It noted `tournaments` did the same before the review; on main, `src/modules/tournaments/lib/reads.ts` still joins `clubMembers` directly.

## Suspected cause

Every table lives in one shared `src/db/schema.ts`, so any module can import any table, and no doc or check says which module owns which.

## Fix

Decide in #459: a documented ownership rule, a check that flags cross-module table imports, or both. Either way, move the `tournaments` read of `club_members` behind a clubs read.
