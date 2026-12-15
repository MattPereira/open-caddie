---
name: retro-remote-afk
description: Run a Retro over every Remote Agent Run not yet retroed, or read specific runs by id.
disable-model-invocation: true
---

# Retro Remote AFK

- **No arguments**: run a Retro, steps 1 to 6.
- **Run ids**: pull them (`pull.ts <run-id> ...`) and answer what happened in them, using [Reading a run](#reading-a-run). Write no Retro page.

## Terms

- **Remote Agent Run**: one CI agent workflow run's recorded sessions, the unit of work in the Remote AFK [Lane](../../../docs/agents/project-board.md#vocabulary).
- **Run attempt**: one attempt of a workflow run, written `<run-id>/<attempt>` (e.g. `48160188274/1`), covering every job in it. A re-run is a new attempt.
- **Retro**: one human-started pass over every run attempt not yet retroed. It leaves one dated page in the private Chief of Staff wiki, `~/Code/chief-of-staff-wiki/open-caddie/retros/`, whose front matter lists the run attempts it covered. A run attempt is _retroed_ once any Retro page lists it.
- **Finding**: a recurring or severe problem in how agents work, seen in any Lane. Each is one GitHub issue labelled `retro-finding`, which collects evidence as comments. Open means unfixed, closed as completed means fixed, and closed as not planned means rejected.
- **Review Agent Rule Request**: a rule a review agent wanted to fail a change for and found no standard for, listed under "Rules this review wanted and could not find" in its verdict. A proposal, not a rule: it becomes one only if the maintainer accepts it.
- **Chain**: one issue plus its closing PRs, and every run attempt on any of them. A multi-issue explore run belongs to each of its issues' Chains.

## Remote Agent Runs

Every agent workflow job (explore, implement, implement-spec's decompose and implement, review) uploads an artifact `remote-agent-run.<workflow>.<job>.<attempt>`, kept 90 days, via `.github/actions/upload-remote-agent-run`.

### Pull

```bash
node .agents/skills/retro-remote-afk/pull.ts --not-retroed       # every run attempt no Retro lists
node .agents/skills/retro-remote-afk/pull.ts 46075484519         # specific run ids
node .agents/skills/retro-remote-afk/pull.ts --since 7d --workflow review
```

It downloads into the shared archive `~/.local/share/open-caddie/remote-agent-runs/` (under `$XDG_DATA_HOME` if set; `REMOTE_AGENT_RUNS_DIR` overrides it), outside every worktree so it outlives a deleted worktree and the artifacts' expiry, decrypts, and prints each run's directory with its workflow, job, subject, status, finish time and run URL. Runs already pulled are skipped. It decides per artifact, not per run, so a re-run's new attempt is fetched, and an artifact whose download was cut short is fetched again.

Decrypting needs the maintainer's age key. When pull reports it missing, see [KEY.md](KEY.md). It decrypts into a temp directory first, so an interrupted pull never leaves a partial `sessions/` that a later pull takes as complete.

### Layout

`<archive>/<run-id>/remote-agent-run.<workflow>.<job>.<attempt>/` holds:

- `manifest.json`: workflow, job, run URL, subject (`issue 176`, `pr 312`, `issues 12 14`, `spec 40`, `ticket 41`), job status, session ids.
- `timeline.txt`: one line per prompt, assistant message, tool call and result, cut to 200 characters, `ERROR` on failed results. Subagents follow their session, each under its own heading. Rewritten on every pull, so a change to `timeline()` reaches runs pulled earlier.
- `sessions/<project>/<session-id>.jsonl`: the raw Claude Code transcripts. Subagents' are under `sessions/<project>/<session-id>/subagents/`. Paths in them start `/home/runner/work/open-caddie/open-caddie`, the runner's checkout of this repo.

### Reading a run

Start with `timeline.txt`: it shows where the run spent its tool calls and where it went wrong. Open the raw `.jsonl` only for the detail behind a line, searching it for that line's text or tool call: it is mostly system prompts and base64 screenshots.

## Retro

A Retro reviews every run attempt no earlier Retro covered, settles with the maintainer what needs fixing, and records the result in issues and one private page. It needs the maintainer's age key and their answers, so it runs on their machine, never in CI.

### 1. Pull

```bash
git -C ~/Code/chief-of-staff-wiki pull --rebase
node .agents/skills/retro-remote-afk/pull.ts --not-retroed
```

This fetches exactly the run attempts no Retro page lists: failed and cancelled runs, and runs that left no PR, included. Each `Warning:` line is an attempt whose artifact expires within 14 days: cover it in this Retro. They print before pulling, so a missing age key or failed decrypt can't hide them.

If it prints `Every Remote Agent Run is retroed.`, the Retro still gets a page (step 6) with an empty run list.

Then read what earlier Retros left:

- the one-off quirks and _listed_ requests on every Retro page
- every Finding: `gh issue list --label retro-finding --state all --limit 200 --json number,title,state,stateReason,body,comments`

### 2. Group by Chain

Read the pulled runs Chain by Chain (one issue plus its closing PRs), using each manifest's `subject`. A multi-issue explore run goes under each of its issues' Chains. Within a Chain, check whether review caught what implement missed.

When a Chain's earlier runs were covered by a past Retro, pull them by run id for context if they haven't expired. Leave them out of this Retro's front matter: they're counted once.

#### Collect Review Agent Rule Requests

Each review run's verdict ends with its Review Agent Rule Requests. Read them from the verdict comment the review posted on its PR (the manifest's subject names the PR), not the transcript, which may hold drafts. A re-reviewed PR has one verdict per review run: match each to its run by the logs link at its foot.

```bash
gh pr view <pr> --json comments --jq '.comments[].body' | awk '/^## Rules this review wanted/{f=1} /^---$|^## Evidence/{f=0} f'
```

Before ranking one, check whether the rule exists now: in `CODING_STANDARDS.md`, a skill, `DESIGN.md`, a lint rule or a check (`.dependency-cruiser.cjs`, `knip.jsonc`, `scripts/checks/`). If it does, mark it covered, linking the rule, and stop there.

### 3. Rank problems

Rank problems by how many runs show them.

- **Seen once, not severe**: a one-off quirk. Note it on the Retro page only.
- **Seen a second time** (in this Retro, or in an earlier Retro's quirks or Review Agent Rule Requests): a new Finding citing both runs.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a new Finding straight away, even from one run.
- **Already a Finding**: new evidence for that issue.
- **A fixed Finding seen again**: the fix didn't hold. New evidence, and the issue reopens.

Review Agent Rule Requests climb the same ladder: seen once, a request is marked _listed_, the request's one-off quirk. Two differences:

- **A violation already on main counts as the second sighting.** When the code the request is about breaks it outside the reviewed PR too (a request that modules own their tables, while another module still queries one directly), make it a Finding straight away. A violation only in the reviewed PR doesn't count: that's what prompted the request in the first place.
- **A rejected request stays rejected.** Seen again, it's new evidence on the closed issue, which stays closed. File one issue to add "deliberately not a rule: X, because Y" to `CODING_STANDARDS.md`, if none exists, so review agents stop wanting it. At 3 or more runs since the rejection, ask the maintainer in step 4 to reconsider.

Match requests by the rule they want, not their wording.

### 4. Decide with the maintainer

Read the code or doc each fix would change, then put every new or reopened Finding to the maintainer as a short brief:

1. **Cost**: how many runs it hit, and what it cost them.
2. **Options**: 2 or 3, always including "leave it". Each names the file it changes: somewhere agents already look, such as a skill, `AGENTS.md`, a doc under `docs/agents/`, a check or a workflow.
3. **Recommendation**: which one, and why.

List the one-off quirks and _listed_ requests below the briefs, one line each, so the maintainer can promote one. File nothing until every Finding has an answer.

### 5. File the Findings

- **New**: one issue labelled `retro-finding`, with what goes wrong, the evidence, the chosen fix and a "Done when". Rank and label it as in [Rank at filing](../../../docs/agents/chief-of-staff.md#rank-at-filing).
- **New, and the maintainer chose "leave it"**: file it with the reason and only the `retro-finding` label, then `gh issue close <n> --reason "not planned"`, so later Retros find the rejection.
- **New evidence**: one comment on the issue. Reopen it with `gh issue reopen <n>` when its fix didn't hold.

Evidence reads the same in a body or a comment, one line per run:

```markdown
- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), review of PR #445: ...
```

Say in words what each run showed, so it makes sense after the artifact expires. Issues are public: paraphrase, quoting at most a short line of agent output, and keep out transcripts and anything that looks like a secret, token, key or player data.

### 6. Write the Retro page

`~/Code/chief-of-staff-wiki/open-caddie/retros/<yyyy-mm-dd>.md` (add `-2` for a second Retro that day). It holds only what the next Retro reads:

```markdown
---
date: 2026-12-08
runs:
  - 48160188274/1
  - 48158091987/1
---

# Retro 2026-12-08

## One-off quirks

- [48158091987/1](https://github.com/MattPereira/open-caddie/actions/runs/48158091987/attempts/1): ...

## Review Agent Rule Requests

- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), PR #445: no rule says ... Listed, Finding #446, or covered by `CODING_STANDARDS.md`.
```

`runs` lists every run attempt this Retro covered, as `<run-id>/<attempt>`, one per line. That list, and nothing else, marks them retroed: list exactly the attempts `--not-retroed` returned. With none: `runs: []`.

`## Review Agent Rule Requests` lists every request from this Retro's review runs.

Commit and push the page, following that repo's `index.md`. The Retro is done when `pull.ts --not-retroed` returns none of the attempts it covered, and every Finding is an issue.
