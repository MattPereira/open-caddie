---
name: retro-remote-afk
description: Run a Retro over the oldest batch of Remote AFK runs not yet retroed, or read specific runs by id. Use when a prompt asks for `/retro-remote-afk` or an AFK Retro, or asks what happened in a Remote AFK run.
---

# Retro Remote AFK

Without run ids, run a Retro: steps 1 to 6, start to finish without waiting for the human, who reads the result afterwards. With run ids, give them to one reader as in step 2 and answer what happened. That isn't a Retro, so write no page.

## Terms

- **Remote AFK run**: one run of an agent workflow, written `<run-id>/<n>` (e.g. `48160188274/1`), covering every job in it. A re-run is another run: `48160188274/2`.
- **Retro**: one pass over the Remote AFK runs that no earlier Retro covered, oldest issue first, until it has read 3 issues. It reads an issue's runs when something went wrong in one of them, and skips the rest as **clean**, apart from a sample of about one clean issue in five. Retros are numbered from 1. Each leaves one page in the private Chief of Staff wiki, `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`.
- **Finding**: a problem in how agents work, seen in any [Lane](../../../docs/agents/project-board.md#board-terms), that clears **the bar**. Once filed, it is one GitHub issue labelled `retro-finding`, which collects evidence as comments. Closed as completed means fixed; closed as not planned means rejected.
- **The bar**: a problem clears it in one of two ways.
  - **Severe**: it broke main, leaked a secret or player data, or ran up cost. Once is enough.
  - **Recurring, costly and fixable**: it was seen twice or more. It also either **changed an outcome** (wrong or missing work reached a PR, a review misjudged, a run failed, the human had to step in) or wasted **30 minutes or more in total** across every run known to have hit it. And its fix **can fail**: a lint rule, a test, a script, a check or a changed workflow, not wording in a doc, skill or prompt. A wanted rule counts by what its absence cost.

## 1. List

```bash
git -C ~/Code/home pull --rebase --autostash   # other sessions leave unsaved edits there
node .agents/skills/retro-remote-afk/runs.ts
```

Run `runs.ts` in the background, since it takes about 20 seconds, and read what earlier Retros left (below) meanwhile.

This Retro's number `<n>` is one more than the last page's in `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`.

`runs.ts` prints this Retro's batch. Keep all of it for step 5:

- **The runs to read**: each issue with why it is read, then each run's subject, status, URL and where to read it. A run with no issue, or an explore run carrying several, is a group of its own and counts as one of the 3 issues.
- **`Skipped as clean`**: the runs this Retro marks covered without reading them.
- **What waits for the next Retro**: runs to read, and runs that are clean so far. An issue whose PR is still open stays among the clean ones, since a person may yet repair or close it.

`runs.ts` decides what is read, so read the whole batch and nothing it skipped. If it prints `Every Remote AFK run is retroed.` or `No Remote AFK run needs reading.`, tell the human and stop.

If it warns that Langfuse can't be reached, it chose without context, cost or missing traces: fix that first with [KEY.md](KEY.md#the-langfuse-read-key), then run it again.

If it warns that a run has no artifact, the run's upload failed: its transcript is in Langfuse if the run was traced, and nowhere otherwise. It still belongs to its batch.

Then read what earlier Retros left:

- every page in the wiki's `solo/open-caddie/retros/remote-afk/`: its items below the bar, in the Found column of its table (older pages list them under Seen once, or split them into quirks and rule requests, and mark Findings the human turned down `declined`)
- every Finding: `gh issue list --label retro-finding --state all --limit 200 --json number,title,state,stateReason,body,comments`

## 2. Read the runs

Start one subagent per group to read, all at once, on your own model. Full traces are too big for your context, so only the readers open them. Give each this prompt:

```text
Read .agents/skills/retro-remote-afk/READER.md and follow it.
Issue: #<issue>
Runs: <run-id>/<n> <workflow>, started <time>; ...
Read from: Langfuse | artifact (<why>)
```

`runs.ts` says where to read each run from: Langfuse, or the artifact when the run ran before tracing shipped or is older than Langfuse Hobby's 30 days. If the Langfuse MCP isn't connected, see [KEY.md](KEY.md#the-langfuse-read-key) first.

While they read, get each job's context and cost with one `mcp__langfuse__queryMetrics` call, `fromTimestamp` and `toTimestamp` spanning the batch:

```json
{
  "view": "observations",
  "dimensions": [{ "field": "sessionId" }, { "field": "name" }],
  "metrics": [
    { "measure": "inputTokens", "aggregation": "max" },
    { "measure": "totalCost", "aggregation": "sum" }
  ],
  "filters": [
    { "column": "type", "operator": "=", "value": "GENERATION", "type": "string" },
    {
      "column": "tags",
      "operator": "any of",
      "value": ["run:<run-id>/<n>", "..."],
      "type": "arrayOptions"
    }
  ],
  "orderBy": [{ "field": "sum_totalCost", "direction": "desc" }],
  "config": { "row_limit": 50 }
}
```

Each job is one Langfuse session, `run-<run-id>-<n>-<job>`, which the page's `trace` link opens. A job has one row per `name`:

- **`LLM Call`** is the main agent. Its `max_inputTokens` is the job's **Context**: its largest context, which is also its final one unless the run compacted. `inputTokens` counts cached tokens, so this is the size the Claude Code status line shows.
- **`Subagent LLM Call`** is the job's subagents. Their context stays off the page.
- A job's **Cost** is the sum of its rows' `sum_totalCost`.

Langfuse prices tokens at the API's list price, but CI runs on the Claude subscription, so this is API-equivalent, not spend. A run read from its artifact adds nothing: its cells say `—`.

When a report comes back, check that its `Read:` line accounts for every run. Send a new reader for any run left unread. A run that Langfuse should hold but doesn't is the problem "trace export fails": rank it in step 3. Before tracing shipped, a missing trace is expected, so it is no problem to rank.

Drop a wanted rule that exists by now in a standard, skill, lint rule or check.

## 3. Rank

Rank problems you saw and rules reviewers wanted together, on what happened and what it cost: a later session, started from the issue, reads the code and works out the cause and the fix. Until then, judge from the problem alone whether its fix can fail or is only wording. Match them by meaning, not wording. Look for each problem first in the earlier Retro pages and Findings from step 1, and add up its sightings and cost across all of them.

When neither has it, and it changed an outcome or could plausibly reach 30 minutes if it recurs, search Langfuse's last 30 days for another sighting, since an earlier Retro may have missed it. `listObservations` takes at most 14 days per call. Filter on a phrase the problem leaves behind, `{"column":"output","operator":"matches","value":"GH_TOKEN","type":"string"}` (or `input`), with `type: "TOOL"`. Only sessions named `run-...` are Remote AFK runs.

Whole traces and PR threads would fill your context, so here and in step 4 open only what decides a Finding:

- **Steps**: list them without their text, `fields: ["id", "startTime", "sessionId"]`, then open the one or two that decide it with `mcp__langfuse__getObservation`.
- **A subagent's step**: open its `output` only, unless its prompt is the evidence.
- **A review**: fetch the one comment, `gh api repos/MattPereira/open-caddie/issues/comments/<id> --jq .body`.

Then place each problem:

- **Below the bar**: goes on the Retro page. If it was seen before, add how often and its total cost (`Seen 2 times, 70s in total.`), so later Retros can add to it.
- **Clears the bar**: a new Finding.
- **Already a Finding, open or fixed**: new evidence on its issue. Reopen a fixed one only if a sighting from after the fix was severe or itself changed an outcome, or if the sightings since the fix wasted 30 minutes in total. Otherwise it stays closed.
- **Turned down before**, as a rejected Finding or marked `declined` on an older page: raise it again only if it has got worse since, by reopening the rejected Finding or filing the declined one as new. Worse means it changed an outcome and hadn't before, or its total wasted time has at least doubled and is over 30 minutes. Otherwise a rejected Finding gets the new evidence and stays closed, and a declined one goes on the page like an item below the bar.

## 4. File the Findings

First check every piece of evidence a new or reopened Finding rests on at its source, and correct or drop whatever the source doesn't show:

- **A step**: open it with `fields: ["input", "output"]`, the observation id its link ends with and a time span that covers it, at most 90 days. If it has passed Langfuse's 30 days, keep the evidence and say it's unchecked.
- **A run read from its artifact**: find it in the transcript.
- **A wanted rule**: read the review comment.

If a Finding no longer clears the bar after that, it goes on the page instead.

Then file what's left:

- **New**: an issue titled by the problem, labelled `retro-finding` and `agent:explore`, which starts a read-only run that comments with the cause, whether it's worth fixing, and a fix. Its body has enough context for an agent that has only the issue.
- **Reopened**: reopen the issue, comment with the evidence, then leave it only the two labels a new one gets, so explore reads that evidence too. For one rejected before, say what got worse.
- **New evidence** on any other Finding: a comment on its issue.

Write each issue body and evidence comment under two headers:

```markdown
### Problem

Review slept 240s on a log that had finished, and wanted a rule on waiting for logs.

### Sources

- **Workflow:** Review PR #445
- **Evidence:** [sleeps 240s](https://us.cloud.langfuse.com/project/cmxmgkwo3062aad0e46ctakbp/traces/<trace id>?observation=<observation id>), [wanted rule](https://github.com/MattPereira/open-caddie/pull/445#issuecomment-<id>)
- **Remote AFK run:** [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1)
```

- **Problem**: a short summary of what happened across all its runs. With several runs, say what happened in each, naming its issue or PR. It stands without the links, because traces leave Langfuse after 30 days and artifacts expire after 90.
- **Sources**: these three bullets for each run. With several runs, nest each run's Evidence and Remote AFK run under its Workflow bullet.
- **Evidence**: every run with a trace links the exact Langfuse step that shows the problem (the `url` the MCP returns with each observation). Add the review comment when it wanted the rule or shows the problem too. Name each link for what it shows. A run read from its artifact has no step, so leave this bullet out: its run link is the evidence.

Keep the run id as the run link's text: `runs.ts` reads a run link named `Run` or `logs` as the issue's own run.

Issues are public: paraphrase the transcripts, and keep out secrets and player data.

## 5. Write the Retro page

Write it once the Findings are filed, so it links their issues. The page is `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/<nnn>.md`, the number padded to three digits (`012.md`) so pages sort in order:

```markdown
---
date: 2026-12-08
runs:
  - 46330565715/1
  - 48158091987/1
  - 48160188274/1
skipped:
  - 48161877020/1
  - 48162310456/1
---

# AFK Retro 12

3 runs read, #440 and PR #332, and 2 skipped. $12.40 API-equivalent, not spend. 3 wait.

| Issue | Read because | What | Run | Context | Cost | Found |
| --- | --- | --- | --- | --- | --- | --- |
| [#440](https://github.com/MattPereira/open-caddie/issues/440) | implement context 162.0k | implement | [trace](https://us.cloud.langfuse.com/project/cmxmgkwo3062aad0e46ctakbp/sessions/<id>) | **162.0k** | $6.10 | Over 150k: its last tests were thinner than its first, so the ticket should have been split. |
|  |  | review | [trace](https://us.cloud.langfuse.com/project/cmxmgkwo3062aad0e46ctakbp/sessions/<id>) | 98.4k | $6.30 | Caught a test that could never fail. |
|  |  |  |  |  |  | Wanted: a rule that ... **→ Finding: [guard rules](https://github.com/MattPereira/open-caddie/issues/450)** |
| [PR #332](https://github.com/MattPereira/open-caddie/pull/332) | clean sample | review (artifact) | [run](https://github.com/MattPereira/open-caddie/actions/runs/46330565715/attempts/1) | — | — | ... |
| Total |  |  | 3 | — | $12.40 |  |

## Skipped

- [#452](https://github.com/MattPereira/open-caddie/issues/452): [implement](https://github.com/MattPereira/open-caddie/actions/runs/48161877020/attempts/1), [review](https://github.com/MattPereira/open-caddie/actions/runs/48162310456/attempts/1). not read: clean
```

One row per run, grouped by issue, oldest issue first: Issue links the issue, or the PR for a run with no issue, on its first row only: leave it blank on the issue's other runs, so they read as a group. Read because is the reason `runs.ts` printed for the issue, on that same first row. What is the workflow, with `(artifact)` for a run read from its artifact. Run links the job's Langfuse session as `trace`, one link per job, or the GitHub Actions run as `run` when it has no trace. Context is the main agent's from step 2, in thousands (`132.5k`); the Total row's is `—`, since context sizes don't add. Cost and the Total row's cost come from step 2 too. Found holds one sentence per row: what the run did wrong or caught, then each rule it wanted as `Wanted: ...`. Give each extra sentence its own row with the other cells blank, and write `clean` when there is nothing. Name the Finding an item feeds in a few words, linked to its issue.

A run over 150k, the [smart zone](../ask-matt/SKILL.md), has run long enough to lower the quality of its work. Bold its Context cell (`**162.0k**`) and give it a Found row of its own: whether its later work got worse, judged from its reader's report, which lists items in the order they happened, and whether its ticket should have been split. If nothing got worse, say so.

`runs` and `skipped` are what mark runs covered. `runs` lists exactly the runs step 1 printed to read, traced or not, and `skipped` exactly those it printed as skipped; the runs left waiting go in neither. A run with no trace gets a Found row saying so.

The Skipped section gives each skipped issue one line, ending `not read: clean`, so the human sees what nobody read. With none skipped, leave out the section and write `skipped: []`.

Commit the page straight to master and push it, as **Saving** in the wiki's `README.md` describes, with the message `open-caddie AFK Retro <n>`.

## 6. Report

Once the page is pushed, or as soon as you can't finish, tell the Chief of Staff. This is the sanctioned channel, not a way around a blocked SendMessage tool:

```bash
pnpm chief:tell --subject 'AFK Retro <n> <done or stopped>' --body '<page link and the Findings filed or reopened, or what stopped you>'
```

Your last message is this session's only report, so it always holds these, in this order:

1. The page's table, with nothing above it. Under it, one line: how many runs were read and how many skipped, the total cost and how many runs wait.
2. `## Findings`: a numbered list of the Findings you filed or reopened, each linked and marked new or reopened, or `None`. For each, say what happened in plain words for someone who hasn't read the runs, how many runs it hit and which outcome it changed or how much time it wasted in total. For one turned down before, say what got worse. Link each piece of evidence as its issue does.
3. `## Subagents`: what each reader cost, from its subagent result. Its token count is already the reader's final context plus its last reply, not a sum over its calls: write it as Context in thousands, and bold a reader over 150k, as in step 5. The readers run at once, so the total time is the longest one's, and the Total row holds only Time. This table stays off the page:

   ```markdown
   | Issue | Context | Time |
   | --- | --- | --- |
   | [#440](https://github.com/MattPereira/open-caddie/issues/440) | **152.1k** | 84s |
   | [PR #332](https://github.com/MattPereira/open-caddie/pull/332) | 89.3k | 66s |
   | Total |  | 84s |
   ```

4. The page's link.

The Retro is done when `runs.ts` no longer prints any run of its batch, read or skipped, every new or reopened Finding is an open issue, all new evidence is on its issue, and your last message holds all four parts, table first.
