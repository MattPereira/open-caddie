---
name: allocate
description: Allocate a work session: fill each Lane's free Capacity with the top Ready cards on the board, after the Interrupts. Use when the human starts a session or asks what to work on next.
disable-model-invocation: true
---

# Allocate

Put the **Interrupts** first, then fill each **Lane**'s free **Capacity** with the board's top Ready cards, act on the plan the human approves, and supervise the Local Workers. The terms are defined in `docs/agents/project-board.md`, **Vocabulary**.

Allocate takes the board's order as given. Ranking and triage belong to `prioritize`. GitHub, git and Orca are the sources of truth: rebuild the picture from them on every run. Every pick leaves a label as its trace, and the next run reads it back.

Every issue or PR number you print is a Markdown link to it: [#292](https://github.com/<owner>/<repo>/issues/292). `<owner>/<repo>` is the survey's `repo`; `/issues/<n>` redirects to `/pull/<n>` for PRs.

Every `orca` command below means the Orca CLI as the orchestration guide's "Resolve the CLI for this session" picks it, `$ORCA_CLI_COMMAND` first. On Linux, bare `orca` outside Orca's terminals is the GNOME screen reader.

## 1. Survey

Run it from the repo root:

```bash
node .agents/skills/allocate/survey.ts            # add --pretty to read it yourself
```

It does the fetching and deriving and prints one JSON picture, so you spend your tokens on judgement only:

- `interrupts`: the Interrupts, in the order to handle them, each with a suggested `action`: `fix`, `merge`, `review`, `resume` or `unblock`.
- `capacity`: each Lane's `limit`, `used` and `free` slots.
- `plan`: the proposed picks per Lane. They're the top Ready cards in queue order, up to each Lane's free slots. A Remote AFK pick is `implement`. A Local AFK pick is `build`; it lands there only when its body names a path a Remote AFK run may not edit, so the human's machine stays free. A HITL pick is `start`. An unprioritized card has a `why` that says so.
- `waiting`: the Ready cards left over once every slot is full, in queue order.
- `running`: the work that fills the used slots.
- `drift`: the open Triage cards, and the Ready or Blocked cards with no Priority.
- `worktrees`: every worktree except the main checkout, with its PR and the `why` it's unfinished.
- `warnings`: a source that failed, such as Orca not running. Say so when you print.

The top 5 interrupts and the top 5 picks in each Lane carry a `detail`: a body excerpt and the last human comment. When that isn't enough, read the full bodies, fetched in parallel:

```bash
node .agents/skills/allocate/survey.ts bodies <n>...
```

Move a Remote AFK pick to Local AFK by hand when it needs the human's machine (local Postgres, Orca, a prod copy, a bug that only shows up there), needs their input along the way, or edits a path a Remote AFK run may not touch without naming it in the body.

Done when every interrupt and pick is understood well enough to describe in 8 words.

## 2. Print the plan

Print the **Interrupts** first, then one table per Lane that has picks: HITL, Remote AFK, then Local AFK. Then print **Running**. Bold the section names; don't use Markdown headings. Put each action and every label in backticks.

```markdown
**Interrupts**: finish these first

| | Action | Item | What | Why |
| --- | --- | --- | --- | --- |
| I1 | `fix` | [#299](…) | skill that picks the next work | checks red |
| I2 | `resume` | `/wt/300-doc` | agent-browser doc by environment | 2 unpushed, no PR |

**HITL** (1 of 2 free): labels `human:in-progress`, assigns you, opens a primed Orca worktree

| | Action | Item | What | P | Size | Why |
| --- | --- | --- | --- | --- | --- | --- |
| H1 | `start` | [#292](…) | local test flakes from shared test DB | P1 | S | |

**Remote AFK** (2 of 4 free): labels `agent:implement`, a Remote Agent Run

| | Action | Item | What | P | Size | Why |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | `implement` | [#301](…) | move seed scripts out of src | P0 | M | |
| R2 | `implement` | [#305](…) | tied players share a position | — | S | run `/prioritize` |

**Local AFK** (1 of 3 free): labels `local-afk`, starts an Orca worker this session supervises

| | Action | Item | What | P | Size | Why |
| --- | --- | --- | --- | --- | --- | --- |
| L1 | `build` | [#413](…) | Blocked status in board sync | P1 | M | edits .github/, Remote AFK can't |

**Running**: Remote AFK [#298](…), Local AFK [#300](…), HITL [#292](…)
```

What is about 8 words in your own words. Why repeats the survey's `why`. A Lane with no free slot gets its header with `(full)` and no table.

When `drift` is non-empty, add one line: `3 in Triage, 2 unranked → run /prioritize`. Then list the top 3 `waiting` cards in one line, so the human can swap one in.

End with:

```markdown
Reply yes to start H1, R1, R2 and L1 (2 Remote Agent Runs, 1 local worker), or edit it: "drop R2", "move R1 to Local AFK", "add #398", "L1 on codex".
```

Ask a follow-up only for an edit you can't act on as given. A swap still has to fit each Lane's free slots, unless the human says to go over them.

Done when the human has approved the plan, as proposed or edited.

## 3. Act on the plan

Act on every pick in the approved plan:

- **HITL**: `gh issue edit <n> --add-label human:in-progress --add-assignee @me`, then open a primed session the human drives, as a top-level worktree. Allocate doesn't supervise it, so `--no-parent` keeps Orca from nesting it under the allocating session:

  ```bash
  orca worktree create --name <n>-<slug> --issue <n> --base-branch origin/main --no-parent --agent claude --prompt "Work on <issue_url>. Read it and its comments, then propose a plan before editing." --json
  ```

  When the issue still needs a decision or its spec needs refining, prime it with `--prompt "/grill-with-docs <issue_url>"` instead.

- **Remote AFK**: `gh issue edit <n> --add-label agent:implement`. Each label starts a Remote Agent Run.
- **Local AFK**: before the first one, load the version-matched guide with `orca skills get orchestration`. Then `gh issue edit <n> --add-label local-afk`, and start the worker from the main checkout:

  ```bash
  orca orchestration worker-start --spec "Use the local-worker skill on <issue_url>." --worktree new-child --name <n>-<slug> --base-branch origin/main --comment "#<n> local-worker" --agent claude --json
  ```

  Keep each receipt's dispatch ID for step 4. The PR gets no `agent:review`, because the worker's skill runs `code-review` itself.

Use `--agent codex` in either command when the human asks for it. Interrupts stay with the human; allocate doesn't act on them.

Print what started: each pick with its link and What, grouped by Lane, with the HITL worktree names.

Done when every pick is acted on and printed.

## 4. Supervise the Local Workers

Skip this step when the plan started no Local Worker. Otherwise this session is their coordinator. Wait for worker mail in the background, so the human can still talk to you:

```bash
orca orchestration check --wait --types worker_done,escalation,question --timeout-ms 900000 --json
```

Each check returns a batch and marks it handled. Handle every message in it, then wait again. A timeout with no mail also means wait again.

- **question**: answer it from the issue, the docs or the code. When you can't, put it to the human word for word with your recommended answer, then reply with theirs.
- **worker_done**: `gh issue edit <n> --remove-label local-afk`, then `orca orchestration worker-release --dispatch <dispatchId>` unless the human is watching its chat. Tell the human the outcome and the PR link.
- **escalation**: follow the orchestration guide's recovery for its stop reason, and tell the human.

Done when every worker you started has sent `worker_done` or been stopped, and you've reported each one: outcome, PR, open blockers. A worker that outlives this session keeps its `local-afk` label, and the next `/allocate` picks it up from there.
