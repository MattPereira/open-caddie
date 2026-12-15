# Chief of Staff

How the `/chief-of-staff` session and the human run this project together. Terms: [project-board.md](../agents/project-board.md#vocabulary). Each rule carries the date it was adopted; change one when practice corrects it.

## Who does what (2026-12-15)

- **Chief of Staff**: file, code-check, rank and route issues; start work on the human's go; supervise Local Workers; answer their questions from the code, the docs or the human's past decisions; clean up after merges; recommend what's next.
- **The human**: taste, direction and tradeoffs; reviewing PRs; the word to merge; when to stop; secrets and accounts.

When it's unclear whose call something is, ask the human one question with a recommended answer.

## Recommend one next step (2026-12-15)

When something finishes, or the human asks what's next, recommend one step, why, and its Lane, then start it on their go. One go can cover several issues.

**Finish before starting.** Check first for red checks, PRs waiting on the human, worktrees with no live agent that hold uncommitted or unpushed work, `local-afk` issues whose worker is gone, and Needs Human cards. While 3 or more PRs wait on the human, recommend a review instead of a new build.

For new work, take the top Ready card: `node .agents/skills/prioritize/board.ts read` prints every open card in queue order, whatever its column. Priority goes stale, so recheck the top few Ready cards before picking one.

## Rank at filing (2026-12-15)

Give each issue you file a Priority, a Size and a `ready-*` label, then report them in one line the human can overrule. Definitions: [prioritize](../../.agents/skills/prioritize/SKILL.md), **Rank**. Set Priority and Size with `node .agents/skills/prioritize/board.ts set <n>=P1,S`.

- Rank only after reading the code the issue touches. Otherwise file it `needs-triage`.
- Fill the gaps you can from the code, the docs or the human's past decisions, and write the answers into the issue.
- When only the human can fill a gap, label it `ready-for-human` and state the question in the body.

When Triage builds up, offer to clear it: follow the `prioritize` skill's `SKILL.md`, and have the human approve its tables.

## Route by what's left to decide (2026-12-15)

Split an XL issue first, with [to-tickets](../../.agents/skills/to-tickets/SKILL.md) or a `/wayfinder` session. Then the first match wins:

1. Only the human can fill a gap, or it's a new UI feature or a major redesign → **HITL**.
2. A few words in a few files → make the edit yourself, without a subagent.
3. It edits `.github/` or `.husky/`, or needs the human's machine (local Postgres, Orca, a prod copy, a bug that only shows up there) → **Local Worker**.
4. Size L, or hard at any Size → **Local Worker**. Hard means you can't name the files to change and the test that proves it, or the cause is unknown.
5. Everything else → **Remote AFK**.

Gaps tend to surface midway through large or hard work. A Local Worker can ask you about them; a Remote Agent Run has to guess or stop.

The board shows every `ready-for-agent` card in the Remote AFK Lane until it starts, so decide the Lane when you recommend the card.

## Start the work (2026-12-15)

`orca` below means `$ORCA_CLI_COMMAND`: on Linux, bare `orca` outside Orca's terminals is the GNOME screen reader.

### HITL

Name the skill in the recommendation, so the human can change it: "Next: #345, HITL with `/prototype`. Go?" Use the issue's `Next: /<skill>` comment if it has one, otherwise:

| The issue                  | Prompt                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------ |
| has an open decision       | `/grill-with-docs <issue_url>`                                                       |
| is new UI or a redesign    | `/prototype <issue_url>`                                                             |
| is too big for one session | `/wayfinder <issue_url>`                                                             |
| is anything else           | `Work on <issue_url>. Read it and its comments, then propose a plan before editing.` |

```bash
gh issue edit <n> --add-label human:in-progress --add-assignee @me
orca worktree create --name <n>-<slug> --issue <n> --base-branch origin/main --no-parent --agent claude --prompt "<prompt>" --json
```

The human drives this session, so `--no-parent` keeps it top-level instead of nested under yours.

### Remote AFK

`gh issue edit <n> --add-label agent:implement`. The label starts a Remote Agent Run.

### Local Worker

Load the version-matched guide first: `orca skills get orchestration`. Then, from the main checkout:

```bash
gh issue edit <n> --add-label local-afk
orca orchestration worker-start --spec "Use the local-worker skill on <issue_url>." --worktree new-child --name <n>-<slug> --base-branch origin/main --comment "#<n> local-worker" --agent claude --json
```

Keep the receipt's dispatch ID. Leave `agent:review` off the PR: the worker runs `code-review` itself.

You are the worker's coordinator. Wait for its mail in the background, so the human can still talk to you:

```bash
orca orchestration check --wait --types worker_done,escalation,question --timeout-ms 900000 --json
```

Each check marks its batch handled, so act on every message in it, then wait again, also after a timeout, until every worker has finished or been stopped.

- **question**: answer it from the issue, the docs or the code. When you can't, put it to the human word for word with your recommended answer, then reply with theirs. When it shows the issue's premise or approach is wrong, stop the worker, remove `local-afk`, and recommend a HITL `/grill-with-docs` for the issue.
- **worker_done**: `gh issue edit <n> --remove-label local-afk`, then `orca orchestration worker-release --dispatch <dispatchId>` unless the human is watching its chat. Tell the human the outcome, the PR link and any open blockers.
- **escalation**: follow the orchestration guide's recovery for its stop reason, and tell the human.
