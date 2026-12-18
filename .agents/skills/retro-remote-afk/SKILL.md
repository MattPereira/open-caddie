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

The lock keeps the [Retro automation](../../../docs/agents/retro-automation.md#the-lock) from starting a second Retro over the same runs. If another Retro holds it, say so and stop, leaving the lock to that Retro. Once you hold it, release it with `gate.ts unlock` when the Retro ends: once step 5's PR is open, or on stopping early.

```bash
git -C ~/Code/home pull --rebase --autostash   # other sessions leave unsaved edits there
gh pr list -R MattPereira/home --search "Retro in:title" --json title,url
node .agents/skills/retro-remote-afk/runs.ts
```

If an earlier Retro's page PR is still open, release the lock, give the human its link and stop: `runs.ts` reads only merged pages, so it would print that Retro's batch again.

GitHub Actions, not Langfuse or the artifacts, says which runs a Retro covers. `runs.ts` finds every agent workflow run of the last 90 days that ran an agent and no Retro page lists, and prints this Retro's batch: each run's subject, status, URL and where to read it, under its issue. If it prints `Every Remote AFK run is retroed.`, release the lock, tell the human and stop.

The batch holds at most 3 issues, because step 2 reads every trace in one context. It takes issues whole, so an issue's implement and review runs land in the same Retro, oldest issue first by its oldest run. It knows a run's issue from the factory's links to the run: its status or findings comment on the issue, and its provenance on the PR that closes the issue. A run with no issue, or an explore run carrying several, is a group of its own and counts as one of the 3. The runs left over, printed as `N more waiting`, wait for the next Retro. Keep the batch for step 5. `runs.ts --count` prints only how many runs no Retro covers.

Then read what earlier Retros left:

- every page in the wiki's `solo/open-caddie/retros/remote-afk/`: its seen-once items, in the Found column of its table (older pages list them under Seen once, or split them into quirks and rule requests)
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

Then sum each run's spend: the tokens and cost Langfuse gives every trace tagged with its `run:` tag, and one total for the Retro. Each job is one Langfuse session, holding a review's verdict turn as a second trace; note each session's id for the run's link. Langfuse prices tokens at the API's list price, but CI runs on the Claude subscription, so this is API-equivalent, not spend. A run read from its artifact adds nothing: its cells say `—`.

## 3. Rank

Problems you saw and rules reviewers wanted climb one ladder. Match them by meaning, not wording. Before counting a problem's runs, search the traces in Langfuse, and every timeline and transcript in the archive (the directory `pull.ts` prints), for it: an earlier Retro may have missed it.

- **Seen once**: goes on the Retro page.
- **Seen twice**, in this Retro or an earlier one: a new Finding.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a new Finding, even from one run.
- **Already a Finding**: new evidence on its issue. If it was fixed, the fix didn't hold, so reopen it. If it was rejected, it stays closed.

## 4. Settle the Findings

First write the page and open its PR, as in step 5, so the human can read how the wiki changes. Open your message with the PR's link, then the page's table under one line: how many runs, their issues, the total cost and how many runs wait. Name each Finding by a few words (**→ Finding: guard rules**) wherever a row feeds it, never a bare code.

Then read the code or doc each fix would change, and give the human a short brief per new or reopened Finding under the table:

1. **Cost**: how many runs it hit, and what it cost them.
2. **Options**: 2 or 3, including "leave it", each naming the file it changes.
3. **Recommendation**: which one, and why.

Bring only Findings; seen-once items go straight to the page. Once every Finding has an answer, file them, then link their issues on the page and push it to its PR:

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

The page reaches the wiki through a PR on the private home repo, not the straight-to-master commit the wiki's `README.md` describes. Write it in a worktree, because other sessions share the `~/Code/home` checkout:

```bash
git -C ~/Code/home worktree add ../home-retro-<yyyy-mm-dd> -b retro-<yyyy-mm-dd> origin/master
```

In that worktree, the page is `wiki/solo/open-caddie/retros/remote-afk/<yyyy-mm-dd>.md` (add `-2` to the page and branch for a second Retro that day):

```markdown
---
date: 2026-12-08
runs:
  - 46330565715/1
  - 48158091987/1
  - 48160188274/1
---

# Retro 2026-12-08

3 runs, #440 and PR #332. $12.40 API-equivalent, not spend. 3 wait.

| Issue | What | Run | Tokens | Cost | Found |
| --- | --- | --- | --- | --- | --- |
| [#440](https://github.com/MattPereira/open-caddie/issues/440) | implement | [trace](https://us.cloud.langfuse.com/project/cmxmgkwo3062aad0e46ctakbp/sessions/<id>) | 2,100,000 | $6.10 | clean |
|  | review | [trace](https://us.cloud.langfuse.com/project/cmxmgkwo3062aad0e46ctakbp/sessions/<id>) | 2,110,000 | $6.30 | Caught a test that could never fail. |
|  |  |  |  |  | Wanted: a rule that ... **→ Finding: [#450](https://github.com/MattPereira/open-caddie/issues/450)** |
| [PR #332](https://github.com/MattPereira/open-caddie/pull/332) | review (artifact) | [run](https://github.com/MattPereira/open-caddie/actions/runs/46330565715/attempts/1) | — | — | ... |
| Total |  | 3 | 4,210,000 | $12.40 |  |
```

One row per run, grouped by issue, oldest issue first: Issue links the issue, or the PR for a run with no issue, on its first row only: leave it blank on the issue's other runs, so they read as a group. What is the workflow, with `(artifact)` for a run read from its artifact. Run links the job's Langfuse session as `trace`, one link per job, or the GitHub Actions run as `run` when it has no trace. Found holds one sentence per row: what the run did wrong or caught, then each rule it wanted as `Wanted: ...`. Give each extra sentence its own row with the other cells blank, and write `clean` when there is nothing. Name the Finding an item feeds, linking its issue once it has one.

`runs` is what marks runs retroed: list exactly the batch step 1 printed, traced or not, and none of the runs left waiting. A run with no trace is a seen-once item unless step 3 made it a Finding.

Commit the page, push the branch and open the PR, titled `Retro <yyyy-mm-dd>`, with `gh pr create -R MattPereira/home`. Its body says what the page adds to the wiki: the runs covered, the seen-once items and the Findings.

Once the PR is open, release the lock:

```bash
node .agents/skills/retro-remote-afk/gate.ts unlock
```

Merge only when the human says to, which ends the session:

```bash
gh pr merge <n> -R MattPereira/home --squash
git -C ~/Code/home worktree remove ../home-retro-<yyyy-mm-dd>
git -C ~/Code/home push origin --delete retro-<yyyy-mm-dd>
git -C ~/Code/home branch -D retro-<yyyy-mm-dd>
git -C ~/Code/home pull --rebase --autostash
```

The Retro is done when `runs.ts` no longer prints any run of its batch, every Finding is an issue, and the lock is released.
