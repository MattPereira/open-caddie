---
status: accepted
date: 2026-12-06
---

# Labels are the source of truth; the Kanban board is a projection

An issue's labels, its open/closed state, its open closing PRs and its open blockers decide where it sits on the Kanban board (user project #5). `.github/workflows/board-sync.yml` works out each issue's **Status** and **Lane** from those and writes them to the board whenever a label, the issue's state, a closing PR or a blocker's state changes, and on demand for every open issue. The sync never writes labels. Dragging a card starts nothing and is overwritten by the next sync; to move a card, change a label.

Workflows and agents already read and write labels, and a GitHub Actions workflow can't start from a board event, so the board has to follow the labels. The other way round would need a second source of truth kept in step by hand. The label → column mapping is computed in one place, `.github/scripts/board-sync.ts`; the Board section of `docs/agents/issue-tracker.md` describes it for agents and changes with it.

Priority and Size are the exception: no label sets them, the sync never touches them, and agents set them on the board directly.

## Considered options

- **Board as the source of truth, labels derived from it** was rejected: no workflow can start from a board event, so dragging a card couldn't start the factory, and every existing workflow and skill reads labels.
- **Built-in board workflows for Status** (item added, closed, reopened, merged) were rejected: they know only open/closed, not the triage and factory states, and they'd fight the sync. Auto-add and auto-archive stay on.
- **GITHUB_TOKEN for the sync** isn't possible: it can't write to a user-owned project. The sync uses `BOARD_PAT`, a classic PAT with only the `project` scope, given only to the sync step.

## Consequences

Labels written with GITHUB_TOKEN start no workflow, and the factory writes most status labels that way. So a workflow that writes labels with GITHUB_TOKEN must dispatch the sync for that issue afterwards: `gh workflow run board-sync.yml -f issue=<n> || true`, with the same token. A failed dispatch never fails the factory run, and `BOARD_PAT` stays out of factory workflows. A polling resync was rejected as too laggy. A missed dispatch leaves the card stale until the next event on that issue, or a manual "resync all" (`gh workflow run board-sync.yml`).
