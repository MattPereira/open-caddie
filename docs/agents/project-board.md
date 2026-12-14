# Project board

The Kanban board is [user project #5](https://github.com/users/MattPereira/projects/5). It is a projection of labels ([ADR 0010](../adr/0010-board-is-a-projection-of-labels.md)): `.github/workflows/board-sync.yml` sets each issue's **Status** and **Lane** from its labels, its open/closed state, its open closing PRs and its open blockers. Read the board for the queue.

- **Move a card by changing a label.** Never drag a card or set Status or Lane yourself: the next sync overwrites it, and a board change starts no workflow.

**Status**, in board column order. When an issue matches more than one row, the row lowest in the table wins, except that Blocked beats both Ready columns:

| Status          | When                                                                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Triage          | `needs-triage`, `needs-info`, or none of the labels below                                                                                                  |
| Blocked         | `wait:dependency`, or `ready-for-agent`/`ready-for-human` with an open blocker                                                                             |
| Ready for Agent | `ready-for-agent`                                                                                                                                          |
| Ready for Human | `ready-for-human`                                                                                                                                          |
| In progress     | `agent:queued`, `agent:implement`, `agent:explore`, `agent:implement-spec`, `agent:in-progress`, `local-worker`, `human:in-progress`, or an open sub-issue |
| Needs Human     | `agent:blocked`, `needs-a-human`                                                                                                                           |
| In review       | an open PR (draft or not) closes the issue                                                                                                                 |
| Done            | the issue is closed                                                                                                                                        |

**Lane**, first match wins: **Local** for `local-worker`; **Human** for `ready-for-human`, `needs-a-human` or `human:in-progress`; **Factory** for `ready-for-agent`, any `agent:*` label, or an open sub-issue labelled `expand-contract`, since the factory starts each expand/contract step and so works the parent; otherwise empty. Syncing an issue also syncs its parent and the open issues it blocks, since no event fires on a parent when a sub-issue changes, nor on a blocked issue when its blocker closes or reopens. Adding or removing a blocker may fire no event either, so the card catches up on the issue's next event or a resync.

Only issues go on the board; a PR shows as its issue's In review. A spec's child tickets are issues too, so they're on the board; group a view by **Parent issue** to follow a spec. Change the mapping in `.github/scripts/board-sync.ts` and this table together. Labels set with GITHUB_TOKEN start no workflow, so a workflow that writes labels with GITHUB_TOKEN must then dispatch the sync for that issue with the same token: `gh workflow run board-sync.yml -f issue=<n> || true`. To fix drift, resync every open issue: `gh workflow run board-sync.yml`.

## Vocabulary

- **Lane**: who drives a card's work. **Human**: the human drives an interactive agent session, or reviews and merges. **Local** (a Local Worker): an Orca worker on the human's machine, driven by the session that allocated it. **Factory**: an unattended, billed GitHub Actions run. The board's Lane field holds the same three names.
- **Prioritize**: the slow judgement call, made now and then (`/prioritize`). It routes the Triage column and gives every Ready for Agent, Ready for Human and Blocked card a **Priority** (P0–P2) and a **Size** (XS–XL). The ranking lasts between sessions.
- **Allocate**: the fast decision made every session (`/allocate`). It takes the board's order as given, puts the Interrupts first, and fills each Lane's free Capacity with the top Ready cards.
- **Queue order**: Priority, then Size (smaller first), then oldest. Unprioritized cards go last.
- **Capacity**: how many cards a Lane works at once: Human 2, Local 3, Factory 5. Each card in flight takes a **Slot**. Human: a `human:in-progress` card in In progress. Local: a `local-worker` card whose worker is live. Factory: a billed run starting or running, a card labelled `agent:implement`, `agent:explore` or `agent:in-progress`, or an `agent:implement-spec` spec still being split, before any ticket carries its `spec:<n>` label. A spec chain builds one ticket at a time, so it holds one Slot.
- **Interrupt**: in-flight work waiting on the human. It comes before new work and takes no Slot: red checks, a PR waiting on review or merge, an idle worktree holding unpushed work, a Local Worker that's gone, a card in Needs Human.
