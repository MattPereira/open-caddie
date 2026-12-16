# Project board

The Kanban board is [user project #5](https://github.com/users/MattPereira/projects/5). It is a projection of labels ([ADR 0010](../adr/0010-board-is-a-projection-of-labels.md)): `.github/workflows/board-sync.yml` sets each issue's **Status** and **Lane** from its labels, its open/closed state, its open closing PRs and its open blockers. Read the board for the queue.

- **Move a card by changing a label.** Never drag a card or set Status or Lane yourself: the next sync overwrites it, and a board change starts no workflow.

**Status**, in board column order. When an issue matches more than one row, the row lowest in the table wins, except that Blocked beats both Ready columns:

| Status          | When                                                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Triage          | `needs-triage`, `needs-info`, or none of the labels below                                                                                               |
| Blocked         | `wait:dependency`, or `ready-for-agent`/`ready-for-human` with an open blocker                                                                          |
| Ready for Agent | `ready-for-agent`                                                                                                                                       |
| Ready for Human | `ready-for-human`                                                                                                                                       |
| In progress     | `agent:queued`, `agent:implement`, `agent:explore`, `agent:implement-spec`, `agent:in-progress`, `local-afk`, `human:in-progress`, or an open sub-issue |
| Needs Human     | `agent:blocked`, `needs-a-human`                                                                                                                        |
| In review       | an open PR (draft or not) closes the issue                                                                                                              |
| Done            | the issue is closed                                                                                                                                     |

**Lane**, first match wins: **Local AFK** for `local-afk`; **HITL** for `ready-for-human`, `needs-a-human` or `human:in-progress`; **Remote AFK** for `ready-for-agent`, any `agent:*` label, or an open sub-issue labelled `expand-contract`, since a Remote AFK run starts each expand/contract step and so works the parent; otherwise empty. Syncing an issue also syncs its parent and the open issues it blocks, since no event fires on a parent when a sub-issue changes, nor on a blocked issue when its blocker closes or reopens. Adding or removing a blocker may fire no event either, so the card catches up on the issue's next event or a resync.

Only issues go on the board; a PR shows as its issue's In review. A spec's child tickets are issues too, so they're on the board; group a view by **Parent issue** to follow a spec. Change the mapping in `.github/scripts/board-sync.ts` and this table together. Labels set with GITHUB_TOKEN start no workflow, so a workflow that writes labels with GITHUB_TOKEN must then dispatch the sync for that issue with the same token: `gh workflow run board-sync.yml -f issue=<n> || true`. To fix drift, resync every open issue: `gh workflow run board-sync.yml`.

## Vocabulary

Agent terms not defined here or in the skill that uses them mean what the [Dictionary of AI Coding](https://github.com/mattpocock/dictionary-of-ai-coding/tree/main/dictionary) says. Quoted definitions are the dictionary's own, and its "user" is the human; when a quote and its entry differ, the entry wins.

- **[HITL](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Human-in-the-loop.md)** (human-in-the-loop): "A working pattern where one or more humans pair with the agent during a session — reviewing, redirecting, or collaborating in real time."
- **[AFK](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/AFK.md)**: "A working pattern where the user kicks off a session and leaves the agent to run unattended (away from keyboard)."
- **[Factory](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Software%20factory.md)**: "A system of work where triggers, not humans, start agent sessions, so more work runs AFK and HITL time is saved for what needs it." Every Lane is part of it; no Lane is the factory on its own.
- **Lane**: how a card's next session runs: **HITL**, **Local AFK** (on the human's machine) or **Remote AFK** (in GitHub Actions). The board's Lane field holds the same three names. Label a card `local-afk` when you hand it to a Local AFK session, and remove it when that session finishes.
- **Remote Agent Run**: one run of an agent workflow in GitHub Actions. It can hold several sessions.
- **[Ticket](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Ticket.md)**: "A handoff artifact scoping one session of work. Stands alone or hangs off a spec. Can block or be blocked by sibling tickets." Ours are GitHub issues, but an issue is a ticket only once it's scoped to one session: a spec, a wayfinder map, an XL issue or a raw bug report isn't one.
- **Orca worker**: a worker started with `worker-start`, which Orca tracks until it reports `worker_done`. Here, each one builds one ticket in its own worktree on the human's machine. A Chief of Staff's in-session subagent also works in Local AFK but is not an Orca worker.
- **Prioritize**: the slow judgement call, made now and then (`/prioritize`). It routes the Triage column and gives every Ready for Agent, Ready for Human and Blocked card a **Priority** (P0–P2) and a **Size** (XS–XL). The ranking lasts between sessions.
- **Queue order**: Priority, then Size (smaller first), then oldest. Unprioritized cards go last.
