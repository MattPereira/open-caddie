# Running a Retro

A Retro reviews every run attempt no earlier Retro covered, records what it saw in the [wiki](wiki/index.md), and files issues for what needs fixing. Terms: [README.md](README.md). The maintainer starts one roughly weekly; nothing schedules it. It needs the maintainer's age key, so it runs on their machine, never in CI.

## 1. Pull

```bash
node .agents/skills/remote-agent-runs/pull.ts --not-retroed
```

This fetches exactly the run attempts no page in `wiki/retros/` lists: failed and cancelled runs, and runs that left no PR, included. Each `Warning:` line is an attempt whose artifact expires within 14 days: cover it in this Retro. How to read a run: the [remote-agent-runs skill](../../.agents/skills/remote-agent-runs/SKILL.md).

If it prints `Every Remote Agent Run is retroed.`, the Retro still gets a page (step 4) with an empty run list.

## 2. Group by Chain

Read the pulled runs Chain by Chain (one issue plus its closing PRs), using each manifest's `subject`. A multi-issue explore run goes under each of its issues' Chains. Within a Chain, check whether review caught what implement missed.

When a Chain's earlier runs were covered by a past Retro, pull them by run id for context (`pull.ts <run-id>`) if they haven't expired, and read that Retro's page. Don't list them in this Retro's front matter: they're counted once.

### Collect Review Agent Rule Requests

Each review run's verdict ends with its [Review Agent Rule Requests](README.md). Read them from the verdict comment the review posted on its PR (the manifest's subject names the PR), not the transcript, which may hold drafts. A re-reviewed PR has one verdict per review run: match each to its run by the logs link at its foot.

```bash
gh pr view <pr> --json comments --jq '.comments[].body' | awk '/^## Rules this review wanted/{f=1} /^---$|^## Evidence/{f=0} f'
```

Before ranking one, check whether the rule exists now: in `CODING_STANDARDS.md`, a skill, `DESIGN.md`, a lint rule or a check (`.dependency-cruiser.cjs`, `knip.jsonc`, `scripts/checks/`). If it does, mark it covered, linking the rule, and stop there.

## 3. Rank problems

Rank problems by how many runs show them.

- **Seen once, not severe**: a one-off quirk. Note it on the Retro page only.
- **Seen a second time** (in this Retro, or in an earlier Retro's quirks or Review Agent Rule Requests): a Finding citing both runs.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a Finding straight away, even from one run.
- **Already a Finding**: add the new runs to that Finding's page. Don't open a duplicate.
- **A `fixed` Finding seen again**: set it back to `open` on the same page, with a note that the fix didn't hold and which runs show it.

Review Agent Rule Requests climb the same ladder: seen once, a request is marked _listed_, the request's one-off quirk. Two differences:

- **A violation already on main counts as the second sighting.** When the code the request is about breaks it outside the reviewed PR too (a request that modules own their tables, while another module still queries one directly), make it a Finding straight away. A violation only in the reviewed PR doesn't count: that's what prompted the request in the first place.
- **A rejected request stays rejected.** When the maintainer rejects a request's fix issue, its Finding goes to `wontfix`, and the rejection stays in the wiki. Seen again, add the new runs to its page without reopening it, and file one issue (step 5) to add "deliberately not a rule: X, because Y" to `CODING_STANDARDS.md`, so review agents stop wanting it. Once it has 3 or more runs since the rejection, flag it in the Retro PR body for the maintainer to reconsider.

Match requests by the rule they want, not their wording.

## 4. Write the pages

### Retro page

`wiki/retros/<yyyy-mm-dd>.md` (add `-2` for a second Retro that day):

```markdown
---
date: 2026-12-08
runs:
  - 48160188274/1
  - 48158091987/1
---

# Retro 2026-12-08

## Chains

### Issue #422, PR #445

What implement and review did, and what went wrong.

## One-off quirks

- [48158091987/1](https://github.com/MattPereira/open-caddie/actions/runs/48158091987/attempts/1): ...

## Review Agent Rule Requests

- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), PR #445: no rule says ... Listed, Finding [slug](../findings/slug.md), or covered by [rule](link).

## Findings

- Created [slug](../findings/slug.md), updated ..., reopened ...
```

`runs` lists every run attempt this Retro covered, as `<run-id>/<attempt>`, one per line. That list, and nothing else, marks them retroed: list every attempt `--not-retroed` returned, and no others. With none: `runs: []`.

`## Review Agent Rule Requests` lists every request from this Retro's review runs, so none is buried in a Chain.

### Finding page

`wiki/findings/<kebab-case-slug>.md`:

```markdown
---
status: open
issue: 446
first-seen: 2026-12-08
last-seen: 2026-12-08
runs:
  - 48160188274/1
  - 47752296707/1
---

# Review approves PRs with failing mutation tests

## What goes wrong

## Evidence

- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), review of PR #445: ...

## Suspected cause

## Fix
```

`status` is `open`, `fixing` (its issue is being worked), `fixed` (merged) or `wontfix`. `issue` is the fix issue's number once filed; leave it out until then.

### Rules for every page

- Cite runs by id and URL, and say in words what each showed: the page must make sense after the run's artifact expires.
- No transcripts, and nothing that looks like a secret, token, key or player data: this repo is public. Paraphrase; quote at most a short line of agent output.

## 5. File fixes

Each Finding that needs work gets its own issue, labelled `needs-triage` (see [issue-tracker.md](../agents/issue-tracker.md)), linking the Finding page. Put its number in the Finding's `issue` and set `status: fixing` once it's being worked.

The fix lands where agents already look: a skill, `AGENTS.md`, a doc under `docs/agents/`, a check or a workflow. Never point agents at this wiki.

## 6. Tidy the wiki

- [index.md](wiki/index.md) lists every Finding and Retro page, one line each: Findings with their status, Retros newest first.
- Merge duplicate Findings into one, keeping all evidence.
- Fix broken links.

## 7. Open a PR

The whole Retro (its page, Finding changes, index) lands as one PR for the maintainer to review. Use the `pr` skill.
