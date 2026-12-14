---
name: retro-factory
description: Run a Retro over every Remote Agent Run not yet retroed, or read specific runs by id.
disable-model-invocation: true
---

# Retro Factory

Terms (Remote Agent Run, run attempt, Retro, Finding, Review Agent Rule Request, Seen on main, Chain): [docs/factory/README.md](../../../docs/factory/README.md).

- **No arguments**: run a Retro, steps 1 to 7.
- **Run ids**: pull them (`pull.ts <run-id> ...`) and answer what happened in them, using [Reading a run](#reading-a-run). Write no wiki pages.

## Remote Agent Runs

Every agent workflow job (explore, implement, implement-spec's decompose and implement, review) uploads an artifact `remote-agent-run.<workflow>.<job>.<attempt>`, kept 90 days, via `.github/actions/upload-remote-agent-run`.

### Pull

```bash
node .agents/skills/retro-factory/pull.ts --not-retroed       # every run attempt no Retro lists
node .agents/skills/retro-factory/pull.ts 46075484519         # specific run ids
node .agents/skills/retro-factory/pull.ts --since 7d --workflow review
```

It downloads into the shared archive `~/.local/share/open-caddie/remote-agent-runs/` (under `$XDG_DATA_HOME` if set; `REMOTE_AGENT_RUNS_DIR` overrides it), outside every worktree, decrypts, and prints each run's directory with its workflow, job, subject, status, finish time and run URL. Runs already pulled are skipped; a re-run's new attempt is fetched.

Decrypting needs the maintainer's age key. When pull reports it missing, see [KEY.md](KEY.md).

### Layout

`<archive>/<run-id>/remote-agent-run.<workflow>.<job>.<attempt>/` holds:

- `manifest.json`: workflow, job, run URL, subject (`issue 176`, `pr 312`, `issues 12 14`, `spec 40`, `ticket 41`), job status, session ids.
- `timeline.txt`: one line per prompt, assistant message, tool call and result, cut to 200 characters, `ERROR` on failed results. Subagents follow their session, each under its own heading.
- `sessions/<project>/<session-id>.jsonl`: the raw Claude Code transcripts. Subagents' are under `sessions/<project>/<session-id>/subagents/`. Paths in them start `/home/runner/work/open-caddie/open-caddie`, the runner's checkout of this repo.

### Reading a run

Start with `timeline.txt`: it shows where the run spent its tool calls and where it went wrong. Open the raw `.jsonl` only for the detail behind a line, searching it for that line's text or tool call: it is mostly system prompts and base64 screenshots.

## Retro

A Retro reviews every run attempt no earlier Retro covered, records what it saw in the [wiki](../../../docs/factory/wiki/index.md), and files issues for what needs fixing. It needs the maintainer's age key, so it runs on their machine, never in CI.

### 1. Pull

```bash
node .agents/skills/retro-factory/pull.ts --not-retroed
```

This fetches exactly the run attempts no page in `docs/factory/wiki/retros/` lists: failed and cancelled runs, and runs that left no PR, included. Each `Warning:` line is an attempt whose artifact expires within 14 days: cover it in this Retro.

If it prints `Every Remote Agent Run is retroed.`, the Retro still gets a page (step 4) with an empty run list.

### 2. Group by Chain

Read the pulled runs Chain by Chain (one issue plus its closing PRs), using each manifest's `subject`. A multi-issue explore run goes under each of its issues' Chains. Within a Chain, check whether review caught what implement missed.

When a Chain's earlier runs were covered by a past Retro, pull them by run id for context if they haven't expired, and read that Retro's page. Leave them out of this Retro's front matter: they're counted once.

#### Collect Review Agent Rule Requests

Each review run's verdict ends with its Review Agent Rule Requests. Read them from the verdict comment the review posted on its PR (the manifest's subject names the PR), not the transcript, which may hold drafts. A re-reviewed PR has one verdict per review run: match each to its run by the logs link at its foot.

```bash
gh pr view <pr> --json comments --jq '.comments[].body' | awk '/^## Rules this review wanted/{f=1} /^---$|^## Seen on main|^## Evidence/{f=0} f'
```

Before ranking one, check whether the rule exists now: in `CODING_STANDARDS.md`, a skill, `DESIGN.md`, a lint rule or a check (`.dependency-cruiser.cjs`, `knip.jsonc`, `scripts/checks/`). If it does, mark it covered, linking the rule, and stop there.

#### Collect Seen on main

Implement PR bodies and review verdicts end with a `## Seen on main` list when the agent saw a bug its change didn't cause. Read every one in this Retro's Chains:

```bash
gh pr view <pr> --json body,comments --jq '.body, .comments[].body' | awk '/^## Seen on main/{f=1;next} /^---$|^## /{f=0} f; /actions\/runs\//'
```

Each list is followed by its footer line, whose run link says which run saw it.

These skip the ranking in step 3: each one is filed in step 5, however often it was seen.

### 3. Rank problems

Rank problems by how many runs show them.

- **Seen once, not severe**: a one-off quirk. Note it on the Retro page only.
- **Seen a second time** (in this Retro, or in an earlier Retro's quirks or Review Agent Rule Requests): a Finding citing both runs.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a Finding straight away, even from one run.
- **Already a Finding**: add the new runs to that Finding's page.
- **A `fixed` Finding seen again**: set it back to `open` on the same page, with a note that the fix didn't hold and which runs show it.

Review Agent Rule Requests climb the same ladder: seen once, a request is marked _listed_, the request's one-off quirk. Two differences:

- **A violation already on main counts as the second sighting.** When the code the request is about breaks it outside the reviewed PR too (a request that modules own their tables, while another module still queries one directly), make it a Finding straight away. A violation only in the reviewed PR doesn't count: that's what prompted the request in the first place.
- **A rejected request stays rejected.** When the maintainer rejects a request's fix issue, its Finding goes to `wontfix`, and the rejection stays in the wiki. Seen again, add the new runs to its page, keep it `wontfix`, and file one issue (step 5) to add "deliberately not a rule: X, because Y" to `CODING_STANDARDS.md`, so review agents stop wanting it. Once it has 3 or more runs since the rejection, flag it in the Retro PR body for the maintainer to reconsider.

Match requests by the rule they want, not their wording.

### 4. Write the pages

#### Retro page

`docs/factory/wiki/retros/<yyyy-mm-dd>.md` (add `-2` for a second Retro that day):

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

## Seen on main

- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), PR #445: the club form won't submit. Filed #450, or already #431.

## Review Agent Rule Requests

- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), PR #445: no rule says ... Listed, Finding [slug](../findings/slug.md), or covered by [rule](link).

## Findings

- Created [slug](../findings/slug.md), updated ..., reopened ...
```

`runs` lists every run attempt this Retro covered, as `<run-id>/<attempt>`, one per line. That list, and nothing else, marks them retroed: list exactly the attempts `--not-retroed` returned. With none: `runs: []`.

`## Review Agent Rule Requests` lists every request from this Retro's review runs, so none is buried in a Chain.

#### Finding page

`docs/factory/wiki/findings/<kebab-case-slug>.md`:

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

`status` is `open`, `fixing` (its issue is being worked), `fixed` (merged) or `wontfix`. `issue` is the fix issue's number once filed; add it then.

#### Rules for every page

- Cite runs by id and URL, and say in words what each showed: the page must make sense after the run's artifact expires.
- Paraphrase, quoting at most a short line of agent output. This repo is public: pages hold no transcripts, and nothing that looks like a secret, token, key or player data.

### 5. File fixes

Each Finding that needs work gets its own issue, labelled `needs-triage` (see [issue-tracker.md](../../../docs/agents/issue-tracker.md)), linking the Finding page. Put its number in the Finding's `issue` and set `status: fixing` once it's being worked.

Each Seen on main bug gets its own `needs-triage` issue too, unless an open issue already covers it (search with `gh issue list --search`): say where it shows, what it does, and which runs saw it. Record the issue number, new or existing, in the Retro page's `## Seen on main`.

The fix lands where agents already look: a skill, `AGENTS.md`, a doc under `docs/agents/`, a check or a workflow. The wiki is for the maintainer; agents reach a fix only through those.

### 6. Tidy the wiki

- [index.md](../../../docs/factory/wiki/index.md) lists every Finding and Retro page, one line each: Findings with their status, Retros newest first.
- Merge duplicate Findings into one, keeping all evidence.
- Fix broken links.

### 7. Open a PR

The whole Retro (its page, Finding changes, index) lands as one PR for the maintainer to review. Use the `pr` skill.
