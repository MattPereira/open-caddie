# Factory wiki

Every page, one line each. Terms: [../README.md](../README.md). Kept up to date by each [Retro](../../../.agents/skills/retro-factory/SKILL.md).

## Findings

- [agent-browser-clicks-miss](findings/agent-browser-clicks-miss.md): `open`. agent-browser clicks on labelled buttons fail or do nothing; agents burn calls trying selectors.
- [pr-body-claims-go-untested](findings/pr-body-claims-go-untested.md): `open`. PR bodies claim behaviour no test backs, and the claim is wrong.
- [bugs-seen-on-main-go-unfiled](findings/bugs-seen-on-main-go-unfiled.md): `open`. Agents see bugs on main outside their ticket; nothing files them.
- [number-input-handler-copied](findings/number-input-handler-copied.md): `fixed`. Forms copied the empty-number-input handler; now one `NumberInput`.
- [agents-reach-for-prettier](findings/agents-reach-for-prettier.md): `fixed`. Agents ran prettier; `AGENTS.md` now names oxfmt.
- [modules-read-other-modules-tables](findings/modules-read-other-modules-tables.md): `wontfix`. Cross-module reads that join are deliberate; agents still avoid them.
- [tickets-ask-for-what-ci-agents-cannot-do](findings/tickets-ask-for-what-ci-agents-cannot-do.md): `wontfix`. Tickets ask for `.github/` edits or prod data that CI agents can't reach.

## Retros

- [2026-12-14](retros/2026-12-14.md): 6 run attempts.
- [2026-12-11](retros/2026-12-11.md): 4 run attempts.
- [2026-12-09](retros/2026-12-09.md): first Retro, 18 run attempts.
