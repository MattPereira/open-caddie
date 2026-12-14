---
status: wontfix
issue: 459
first-seen: 2026-12-09
last-seen: 2026-12-14
runs:
  - 48444367617/1
  - 48445240881/1
  - 49180851594/1
  - 49181706669/1
---

# Modules query other modules' tables

## What goes wrong

A module reads another module's table directly instead of calling that module's read. Nothing flags it: `src/modules/README.md` enforces how a module is imported (through its entry points) but not whose tables it may touch, and layering in `.dependency-cruiser.cjs` is a commented stub. A storage change in the owning module then breaks modules that never import it. A review asked for the rule (a Review Agent Rule Request), and `tournaments` already breaks it on main, so it is a Finding from its first sighting.

## Rejected

The maintainer closed #459 as won't fix on 2026-12-12:

- Writes already stay in the owning module: each module writes only its own tables.
- Cross-module reads that join in SQL are deliberate. Nearly every module joins `users`, `rounds`, `courses`, `clubs`, `seasons` and `tournaments`. Banning that would turn joins into extra queries and force a big refactor, for a single-database app where no bug has come from it.
- The `tournaments` join on `club_members` stays.
- To revisit only if a cross-module read breaks after the owning module changes its storage.

Agents still act as if the rule existed, because nothing they read says it was rejected. Since the rejection: 2 runs.

## Evidence

- [48444367617/1](https://github.com/MattPereira/open-caddie/actions/runs/48444367617/attempts/1), implement of #346: the Season Standings Guest filter queried the clubs module's `club_members` table from the seasons module.
- [48445240881/1](https://github.com/MattPereira/open-caddie/actions/runs/48445240881/attempts/1), review of PR #448: moved that lookup behind a clubs read, and listed the missing rule. It noted `tournaments` did the same before the review; on main, `src/modules/tournaments/lib/reads.ts` still joins `clubMembers` directly.
- [49180851594/1](https://github.com/MattPereira/open-caddie/actions/runs/49180851594/attempts/1), implement of #348 (after the rejection): to flag Guests, it read membership through the clubs module's `getClubMemberIds`, an extra query, "so the tournaments module doesn't query `club_members` itself". The PR body listed main's existing join as left out.
- [49181706669/1](https://github.com/MattPereira/open-caddie/actions/runs/49181706669/attempts/1), review of PR #545 (after the rejection): moved a Club-membership subquery that rounds and tournaments both copied into the clubs module, saying the clubs module owns membership. Removing the duplicate was fair; the ownership reasoning is the rejected rule.

## Suspected cause

Every table lives in one shared `src/db/schema.ts`, so any module can import any table, and no doc or check says which module owns which. The rejection is recorded only on #459, which agents don't read.

## Fix

Won't fix as a rule. Instead, record in `CODING_STANDARDS.md` that it is deliberately not a rule: cross-module reads may join another module's tables; writes stay in the owning module. Filed as #555.
