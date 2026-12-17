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

**[Lane](#board-terms)**, first match wins: **Local AFK** for `local-afk`; **HITL** for `ready-for-human`, `needs-a-human` or `human:in-progress`; **Remote AFK** for `ready-for-agent`, any `agent:*` label, or an open sub-issue labelled `expand-contract`, since a Remote AFK run starts each expand/contract step and so works the parent; otherwise empty. Label a card `local-afk` when you hand it to a Local AFK session, and remove it when that session finishes. Syncing an issue also syncs its parent and the open issues it blocks, since no event fires on a parent when a sub-issue changes, nor on a blocked issue when its blocker closes or reopens. Adding or removing a blocker may fire no event either, so the card catches up on the issue's next event or a resync.

Only issues go on the board; a PR shows as its issue's In review. A spec's child tickets are issues too, so they're on the board; group a view by **Parent issue** to follow a spec. Change the mapping in `.github/scripts/board-sync.ts` and this table together. Labels set with GITHUB_TOKEN start no workflow, so a workflow that writes labels with GITHUB_TOKEN must then dispatch the sync for that issue with the same token: `gh workflow run board-sync.yml -f issue=<n> || true`. To fix drift, resync every open issue: `gh workflow run board-sync.yml`.

## Board terms

- **Lane**: how a card's next session runs. **[HITL](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/Human-in-the-loop.md)** (human-in-the-loop): the human works with the agent during the session. **Local AFK** and **Remote AFK** ([away from keyboard](https://github.com/mattpocock/dictionary-of-ai-coding/blob/main/dictionary/AFK.md)): the agent runs unattended, on the human's machine or in GitHub Actions.
- **Remote AFK run**: one run of an agent workflow in GitHub Actions, written `<run-id>/<n>`; a re-run is another run. It can hold several sessions.
- **Prioritize**: the slow judgement call, made now and then (`/prioritize`). It routes the Triage column and gives every Ready for Agent, Ready for Human and Blocked card a **Priority** (P0–P2) and a **Size** (XS–XL). The ranking lasts between sessions.
- **Queue order**: Priority, then Size (smaller first), then oldest. Unprioritized cards go last.
