---
name: retro-remote-afk
description: Run a Retro over the oldest batch of Remote AFK runs not yet retroed, reading its Langfuse traces first, or read specific runs by id.
disable-model-invocation: true
---

# Retro Remote AFK

With no arguments, run a Retro: steps 1 to 5. With `unattended`, run one with no human watching: the [Retro automation](../../../docs/agents/retro-automation.md) started it, so settle Findings as step 4 says for that. With run ids, read them as in step 2 and answer what happened. That isn't a Retro, so take no lock and write no page.

## Terms

- **Remote AFK run**: one run of an agent workflow, written `<run-id>/<n>` (e.g. `48160188274/1`), covering every job in it. A re-run is another run: `48160188274/2`.
- **Retro**: one pass, with the human or unattended, over the Remote AFK runs of up to 3 issues that no earlier Retro covered, oldest issue first. It leaves one dated page in the private Chief of Staff wiki, `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`.
- **Finding**: a recurring or severe problem in how agents work, seen in any [Lane](../../../docs/agents/project-board.md#board-terms). Each is one GitHub issue labelled `retro-finding`, which collects evidence as comments. Closed as completed means fixed; closed as not planned means rejected.

## 1. List

```bash
node .agents/skills/retro-remote-afk/gate.ts lock
```

The lock keeps the [Retro automation](../../../docs/agents/retro-automation.md#the-lock) from starting a second Retro over the same runs. If another Retro holds it, say so and stop, leaving the lock to that Retro. Once you hold it, release it with `gate.ts unlock` when the Retro ends: after step 5's push, or on stopping early.

```bash
git -C ~/Code/home pull --rebase --autostash   # other sessions leave unsaved edits there
node .agents/skills/retro-remote-afk/runs.ts
```

GitHub Actions, not Langfuse or the artifacts, says which runs a Retro covers. `runs.ts` finds every agent workflow run of the last 90 days that ran an agent and no Retro page lists, and prints this Retro's batch: each run's subject, status, URL and where to read it, under its issue. If it prints `Every Remote AFK run is retroed.`, release the lock, say so and stop.

The batch holds at most 3 issues, because step 2 reads every trace in one context. It takes issues whole, so an issue's implement and review runs land in the same Retro, oldest issue first by its oldest run. It knows a run's issue from the factory's links to the run: its status or findings comment on the issue, and its provenance on the PR that closes the issue. A run with no issue, or an explore run carrying several, is a group of its own and counts as one of the 3. The runs left over, printed as `N more waiting`, wait for the next Retro. Keep the batch for step 5. `runs.ts --count` prints only how many runs no Retro covers.

Then read what earlier Retros left:

- every page in the wiki's `solo/open-caddie/retros/remote-afk/`: its seen-once items (older pages split them into quirks and rule requests)
- every Finding: `gh issue list --label retro-finding --state all --limit 200 --json number,title,state,stateReason,body,comments`

## 2. Read the runs

Read Langfuse first. Pull an artifact only when Langfuse can't serve the run.

- **Langfuse**: a run `runs.ts` reads from Langfuse is found through the Langfuse MCP by its `run:<run-id>/<n>` tag. Each job is one Langfuse session, `run-<run-id>-<n>-<job>`. If the MCP isn't connected, see [KEY.md](KEY.md#the-langfuse-read-key).
- **Artifact**, read through `pull.ts <run-id> ...`, only when:
  1. Langfuse holds no trace for a run. It is still a run of this Retro: read its artifact, and rank it in step 3 as the problem "trace export fails": seen once on the page, a Finding when it recurs.
  2. `runs.ts` says the run ran before tracing shipped, or is older than Langfuse Hobby's 30 days. Before tracing, a missing trace is expected, so it is no problem to rank.
  3. An issue needs a run older than 30 days to make sense of this Retro's runs.

  `pull.ts` downloads and decrypts the run's artifacts and writes each one's `timeline.txt`. Search its raw transcripts under `sessions/` only for the detail behind a timeline line: they are mostly system prompts and screenshots. If the age key is missing, see [KEY.md](KEY.md).

Read an issue's implement and review runs together, and check what review caught that implement missed.

Each review verdict also lists rules the reviewer wanted and could not find. Collect them from the PR:

```bash
gh pr view <pr> --json comments --jq '.comments[].body + "\n---"' | awk '/^## Rules this review wanted/{f=1} /^---$|^## Evidence/{f=0} f'
```

Drop a wanted rule that exists by now in a standard, skill, lint rule or check.

Then sum each issue's spend: the tokens and cost Langfuse gives every trace tagged `issue:<n>` in a run this Retro covers (its `run:` tag), and one total for the Retro. An explore trace carries every issue of its batch, so it counts in each of their rows: sum the total over distinct traces, not over the rows. Langfuse prices tokens at the API's list price, but CI runs on the Claude subscription, so this is API-equivalent, not spend. A run read from its artifact adds nothing: say so beside the issue.

## 3. Rank

Problems you saw and rules reviewers wanted climb one ladder. Match them by meaning, not wording. Before counting a problem's runs, search the traces in Langfuse, and every timeline and transcript in the archive (the directory `pull.ts` prints), for it: an earlier Retro may have missed it.

- **Seen once**: goes on the Retro page.
- **Seen twice**, in this Retro or an earlier one: a new Finding.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a new Finding, even from one run.
- **Already a Finding**: new evidence on its issue. If it was fixed, the fix didn't hold, so reopen it. If it was rejected, it stays closed.

## 4. Settle the Findings

Read the code or doc each fix would change, then give the human a short brief per new or reopened Finding:

1. **Cost**: how many runs it hit, and what it cost them.
2. **Options**: 2 or 3, including "leave it", each naming the file it changes.
3. **Recommendation**: which one, and why.

Bring only Findings; seen-once items go straight to the page. Once every Finding has an answer, file them:

- **New**: an issue labelled `retro-finding` with the problem, the evidence, the chosen fix and a "Done when". Rank and label it as in [Rank at filing](../../../docs/agents/chief-of-staff.md#rank-at-filing).
- **New, but "leave it"**: file it with the reason and only the `retro-finding` label, then `gh issue close <n> --reason "not planned"`, so later Retros find the rejection.
- **New evidence**: a comment on the issue.

**Unattended**, no one can answer, so the human settles each Finding later from the board, and no Retro starts by itself until they have. Write the same brief, and add new evidence as a comment as above, but file new and reopened Findings for the human to settle:

- **New**: an issue labelled `retro-finding` and `needs-triage`, with the problem, the evidence, the brief and a "Done when" per option. Give it a Priority and a Size as in [Rank at filing](../../../docs/agents/chief-of-staff.md#rank-at-filing).
- **Reopened**: reopen it, add `needs-triage`, remove any `ready-*` label, and comment with the new evidence and the brief.

`needs-triage` is an exception to Rank at filing, which gives an issue whose code you have read a `ready-*` label: here it marks a Finding the human hasn't decided. Settling one swaps it for a `ready-*` label, or closes the issue as not planned. Leave every Finding open: only the human rejects one.

Write evidence as one line per run, saying what it showed, since traces leave Langfuse after 30 days and artifacts expire after 90:

```markdown
- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), review of PR #445: ...
```

Issues are public: paraphrase the transcripts, and keep out secrets and player data.

## 5. Write the Retro page

`~/Code/home/wiki/solo/open-caddie/retros/remote-afk/<yyyy-mm-dd>.md` (add `-2` for a second Retro that day):

```markdown
---
date: 2026-12-08
runs:
  - 48160188274/1
  - 48158091987/1
---

# Retro 2026-12-08

## Spend

API-equivalent, not spend.

| Issue                                                   | Runs                         | Tokens    | Cost   |
| ------------------------------------------------------- | ---------------------------- | --------- | ------ |
| [#440](https://github.com/MattPereira/open-caddie/issues/440) | 48158091987/1, 48160188274/1 | 4,210,000 | $12.40 |
| Total                                                   | 2                            | 4,210,000 | $12.40 |

## Seen once

### [PR #445](https://github.com/MattPereira/open-caddie/pull/445), [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1)

- Problem: ...
- Rule wanted: ...
```

`runs` is what marks runs retroed: list exactly the batch step 1 printed, traced or not, and none of the runs left waiting. A run with no trace is a seen-once item unless step 3 made it a Finding. Give each PR one heading, or each run when it has no PR, with its items as bullets.

Commit and push the page, following the wiki's `README.md`, then release the lock:

```bash
node .agents/skills/retro-remote-afk/gate.ts unlock
```

The Retro is done when `runs.ts` no longer prints any run of its batch, every Finding is an issue, and the lock is released.
