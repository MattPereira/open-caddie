# Factory

The factory is the agent environment that builds open-caddie: the CI agent workflows, the skills, `AGENTS.md`, the docs agents read and the checks they run. These docs are for improving it. CI agents never read them: a fix lands where agents already look.

## Vocabulary

- **Factory**: the whole system of triggers that start agent sessions, local and remote, as the [dictionary](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Software%20factory.md) defines it. Not one Lane: see [Lane](../agents/project-board.md#vocabulary).
- **Remote Agent Run**: one CI agent workflow run's recorded sessions, the unit of Remote AFK work. See the [retro-factory skill](../../.agents/skills/retro-factory/SKILL.md).
- **Run attempt**: one attempt of a workflow run, written `<run-id>/<attempt>` (e.g. `48160188274/1`), covering every job in it. A re-run is a new attempt.
- **Retro**: one human-started pass over every run attempt not yet retroed. Each Retro is one dated page in [wiki/retros/](wiki/retros/), whose front matter lists the run attempts it covered. A run attempt is _retroed_ once any Retro page lists it.
- **Finding**: one recurring problem or pattern seen across runs, with its own page in [wiki/findings/](wiki/findings/) that collects evidence from Retro to Retro. Its status is `open`, `fixing`, `fixed` or `wontfix`.
- **Review Agent Rule Request**: a rule a review agent wanted to fail a change for and found no standard for, listed under "Rules this review wanted and could not find" in its verdict. A proposal, not a rule: it becomes one only if the maintainer accepts it.
- **Chain**: one issue plus its closing PRs, and every run attempt on any of them. A multi-issue explore run belongs to each of its issues' Chains.

## Docs

- [retro-factory skill](../../.agents/skills/retro-factory/SKILL.md): run a Retro with `/retro-factory`.
- [wiki/index.md](wiki/index.md): every wiki page, one line each.
