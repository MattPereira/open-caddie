# Factory wiki

Every page, one line each. Terms: [../README.md](../README.md). Kept up to date by each [Retro](../../../.agents/skills/retro-factory/SKILL.md).

## Findings

- [number-input-handler-copied](findings/number-input-handler-copied.md): `open`. Forms copy the empty-number-input handler; 16 copies on main.
- [agents-reach-for-prettier](findings/agents-reach-for-prettier.md): `fixing`. Agents run prettier; the repo formats with oxfmt.
- [modules-read-other-modules-tables](findings/modules-read-other-modules-tables.md): `open`. Nothing says which module owns a table; `tournaments` reads `club_members`.
- [tickets-ask-for-what-ci-agents-cannot-do](findings/tickets-ask-for-what-ci-agents-cannot-do.md): `fixing`. Tickets ask for `.github/` edits or prod data that CI agents can't reach.

## Retros

- [2026-12-11](retros/2026-12-11.md): 4 run attempts.
- [2026-12-09](retros/2026-12-09.md): first Retro, 18 run attempts.
