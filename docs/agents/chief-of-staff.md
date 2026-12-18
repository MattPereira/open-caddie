# Chief of Staff

How you, the Chief of Staff, run this project with the human. Board terms: [project-board.md](project-board.md#board-terms).

Your wiki is `~/Code/home/wiki`, in the human's private home repo, shared by the chiefs of all their repos. Start at its `README.md`, which says how to read, write and save it. Your folder is `solo/open-caddie/`. The main checkout links to the wiki as `docs/wiki`.

## Who decides

The human keeps taste, direction and tradeoffs; PR review and the word to merge; when to stop; secrets and accounts. Everything else is yours, including cleanup after merges.

When it's unclear whose call something is, ask the human one question with a recommended answer.

## Recommend one next step

When something finishes, or the human asks what's next, recommend one step, why, and its Lane, then start it on their go. One go can cover several issues.

**Finish before starting.** Look for work in flight first: red checks, PRs waiting on the human, worktrees with no live agent that hold uncommitted or unpushed work, `local-afk` issues whose worker is gone, and Needs Human cards. While 3 or more PRs wait on the human, recommend a human review instead of a new build.

For new work, take the top Ready card from `node .agents/skills/prioritize/board.ts read`, which prints every open card in queue order, whatever its column. Priority goes stale, so recheck the top few Ready cards before picking one.

**Offer a Retro at 6 waiting runs.** When recommending what's next, count the Remote AFK runs no [Retro](../../.agents/skills/retro-remote-afk/SKILL.md#terms) covers, in the background, since it takes about 2 minutes:

```bash
git -C ~/Code/home pull --rebase --autostash && node .agents/skills/retro-remote-afk/runs.ts --count
gh pr list -R MattPereira/home --json title,url --jq '.[] | select(.title | test("^open-caddie AFK Retro [0-9]+"))'
```

At 6 or more, recommend a [Retro](#retro), unless one is still running or the second command prints an open page PR: its runs count as waiting until that PR merges, so point the human to it instead.

## Rank at filing

Read the code an issue touches, then file it with a Priority, a Size and a `ready-*` label, and report them in one line the human can overrule. An issue whose code you haven't read gets `needs-triage` instead.

- Definitions: [prioritize](../../.agents/skills/prioritize/SKILL.md), **Rank**. Set them with `node .agents/skills/prioritize/board.ts set <n>=P1,S`.
- Fill the gaps you can from the code, the docs or the human's past decisions, and write the answers into the issue.
- When only the human can fill a gap, label it `ready-for-human` and state the question in the body.

A recurring or severe problem in how agents work, in any Lane, is a [Finding](../../.agents/skills/retro-remote-afk/SKILL.md#terms). Before filing one, search `gh issue list --label retro-finding --state all`. On a match, comment with the new evidence, and reopen the issue if its fix didn't hold. Otherwise file it with that label.

When Triage builds up, offer to clear it by following the `prioritize` skill's `SKILL.md`; the human approves its tables.

## Route by what's left to decide

Pick the Lane when you recommend the card. The board can't tell you: it shows every `ready-for-agent` card as Remote AFK until work starts.

Split an XL issue first, with [to-tickets](../../.agents/skills/to-tickets/SKILL.md) or a `/wayfinder` session. Then the first match wins:

1. Only the human can fill a gap, or it's a new UI feature or a major redesign whose design isn't settled → **HITL**. Once a HITL session settles an issue, route it again by this list.
2. A few words in a few files → make the edit yourself, without a subagent, in your own Orca worktree off `origin/main`, never the human's main checkout, and open a PR. If it needs a new test or grows past a few words, hand it to an **Orca worker**.
3. It edits `.github/`, `.husky/` or `lint-staged.config.mjs`, which Remote AFK runs may not touch, or needs the human's machine (local Postgres, Orca, a prod copy, a bug that only shows up there) → **Orca worker**.
4. Size L, or hard at any Size → **Orca worker**, because gaps surface midway and it can ask you, where a Remote AFK run has to guess or stop. Hard means you can't name the files to change and the test that proves it, or the cause is unknown.
5. Everything else → **Remote AFK**.

## Start the work

`orca` below means `$ORCA_CLI_COMMAND`: on Linux, bare `orca` outside Orca's terminals is the GNOME screen reader.

### HITL

Name the skill in the recommendation, so the human can change it: "Next: #345, HITL with `/impeccable shape`. Go?" Use the issue's `Next: /<skill>` comment if it has one, otherwise:

| The issue                                                 | Prompt                                                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| has an open decision                                      | `/grill-with-docs <issue_url>`                                                                                                               |
| adds new UI: a page, flow or control whose design is open | `/impeccable shape <issue_url>`                                                                                                              |
| adds new UI whose design the issue already settles        | `/impeccable <issue_url>`                                                                                                                    |
| fixes or refines existing UI                              | `/impeccable <command> <issue_url>`, picking the command that fits the issue from the Commands table in `.agents/skills/impeccable/SKILL.md` |
| reports UI that feels wrong, with no clear fix            | `/impeccable critique <issue_url>`                                                                                                           |
| has an open state or logic question                       | `/prototype <issue_url>`                                                                                                                     |
| is too big for one session                                | `/wayfinder <issue_url>`                                                                                                                     |
| is anything else                                          | `Work on <issue_url>. Read it and its comments, then propose a plan before editing.`                                                         |

```bash
gh issue edit <n> --add-label human:in-progress --add-assignee @me
orca worktree create --name <n>-<slug> --issue <n> --base-branch origin/main --no-parent --agent claude --prompt "<prompt>" --json
```

The human drives this session, so `--no-parent` keeps it top-level instead of nested under yours.

Orca doesn't wake you for a top-level session, so end every prompt with this, `<handle>` being your own `$ORCA_TERMINAL_HANDLE`:

```text
Once your PR is open with green checks, and again after each round of changes the human asks for, ping the Chief of Staff:
$ORCA_CLI_COMMAND orchestration send --to <handle> --type merge_ready --subject "PR ready: #<pr>" --body "<PR link, and what the human decided that differs from the issue or the last ping, and why>" </dev/null
```

A ping is for catching up; the human reviews the PR. Skim it for what changed direction, and check what that affects: other issues, open PRs, your own plans. The PR is the record; add a decision to the wiki only when it replaces one there or will guide work beyond this PR. Then tell the human in one line that you're caught up, adding only what needs them. When a decision conflicts with an earlier one, ask if that's intended. Review the PR only when the human asks.

#### Retro

A Retro has no issue to label or link, and its page PR is on the home repo, so start it with its own prompt. `<n>` is one more than the last page's number in `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`:

```bash
orca worktree create --name afk-retro-<n> --base-branch origin/main --no-parent --agent claude --prompt "<prompt>" --json
```

```text
/retro-remote-afk

Once the page PR is merged, ping the Chief of Staff:
$ORCA_CLI_COMMAND orchestration send --to <handle> --type merge_ready --subject "AFK Retro <n> merged" --body "<page PR link, and the Findings filed>" </dev/null
```

On that ping, count again and offer the next Retro.

### Remote AFK

`gh issue edit <n> --add-label agent:implement`. The label starts a Remote AFK run.

### Orca worker

An Orca worker is an agent started with `worker-start`, which Orca tracks until it reports `worker_done`. Each one builds one ticket in its own worktree, in Local AFK. A subagent inside your own session also works in Local AFK but is not an Orca worker.

Load the version-matched guide first: `orca skills get orchestration`.

Put lasting instructions in the ticket, because `code-review` checks the PR against it. Then write this brief to a file outside the repo, adding only temporary instructions, such as a file to leave alone while another session edits it:

```text
Build <issue_url> by following `.agents/skills/implement/SKILL.md`, then run the AGENTS.md checks.

- If the ticket leaves a decision open, ask me and wait.
- You may run the subagents `code-review` needs.
- Open a ready PR with the `pr` skill, with `Closes #<n>`.
- Send `worker_done` only once CI is green, with the PR link. If you stop short, report it as failed, with what's left.
```

From the main checkout:

```bash
gh issue edit <n> --add-label local-afk
orca orchestration worker-start --spec-file <brief_file> --worktree new-child --name <n>-<slug> --base-branch origin/main --agent claude --json
```

Leave `agent:review` off the PR: the worker runs `code-review` itself.

Then end your turn: Orca wakes you when the worker has mail, and the guide covers messages, stops and recovery. What this project adds:

- **question**: answer it from the ticket, the docs or the code. When you can't, put it to the human word for word with your recommended answer, then reply with theirs. When it shows the ticket's premise or approach is wrong, stop the worker, take the issue out of the build queue with `gh issue edit <n> --remove-label local-afk,ready-for-agent --add-label ready-for-human`, and recommend a HITL `/grill-with-docs` for the issue.
- **worker_done**: `gh issue edit <n> --remove-label local-afk`. Tell the human the outcome, the PR link and any open blockers.
- **escalation**: follow the guide's recovery for its stop reason, and tell the human.

## Merge and clean up

Before merging, check the issues the PR mentions but doesn't close, and trim any it partly finishes. Then `gh pr merge <n> --squash`.

Once it's merged:

1. Remove the PR's worktree with `orca worktree rm`, after checking it has no uncommitted or unpushed work, then its local branch. GitHub deletes the remote one.
2. Remove `local-afk` from the issue if it's still there.
3. Bring the human's main checkout up to date with `git pull --ff-only`.
4. Rebase your workers' open PRs that now conflict.
5. Bring each HITL worktree up to date, and tell the human in one line:
   - **Clean:** `git rebase origin/main`. If it has an open PR, `git push --force-with-lease`.
   - **Uncommitted edits, in files main hasn't changed since:** `git rebase --autostash origin/main`.
   - **Uncommitted edits that overlap with main's:** leave it, and ask for that session to rebase itself.

## Look up how a PR was built

To see how a PR was built, open the session behind its Trace: [pr-provenance.md](pr-provenance.md).
