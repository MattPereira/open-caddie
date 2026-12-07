---
name: prioritize
description: Prioritize the board: route its Triage column, then give every Ready and Blocked card a Priority and a Size. Use when the human asks to prioritize, triage the board or rank the backlog.
---

# Prioritize

Turn the board into a ranked queue in two phases: **Triage** routes the Triage column, **Rank** gives every Ready and Blocked card a Priority and a Size. Allocate reads the result every session, so the ranking is meant to last: each run reviews it, and changes a value only for a reason.

`/prioritize` runs both phases, Triage first, because Triage feeds Rank. `/prioritize triage` or `/prioritize rank` runs one.

The board is a projection of labels (`docs/agents/issue-tracker.md`, **Board**): move a card by changing its labels, and leave Status and Lane to the sync. Priority and Size have no label; `board.ts set` writes them.

Every issue or PR number you print is a Markdown link to it.

## Read the board

```bash
node .agents/skills/prioritize/board.ts read            # add --pretty to read it yourself
```

It prints every open card on the board in queue order (Priority, then Size smallest first, then oldest; unranked last), each with its Status, Lane, labels, Priority, Size, `ageDays`, open `blockedBy` and `blocking`, a body `excerpt` and the `lastComment` by a human. Some cards carry more:

- `mergedBy`: a merged PR that closes this still-open issue.
- `checklist`: a tracking issue's `- [ ] #n` sub-issues, `total` and `open`.
- `answered`: on a `needs-info` card, whether a human commented after the label went on.

`recentMerges` lists the PRs merged in the last 14 days and the issues each closed. When an excerpt isn't enough to judge a card, read the full bodies and human comments, in parallel:

```bash
node .agents/skills/prioritize/board.ts bodies <n>...
```

## 1. Triage

Make one call for every card in the Triage column. Skip a `needs-info` card unless it is `answered`.

| Call | When |
| --- | --- |
| `→ ready-for-agent` | Specified well enough for an agent to build without asking |
| `→ ready-for-human` | Buildable, but the human has to drive it |
| `→ ready-for-*` + `blocked by #n` | Buildable after open work; add the native blocker so the board shows it Blocked |
| `→ needs-info` | Missing something only the reporter can supply; the call carries the question |
| `→ agent:explore` | The call depends on what the code does; a billed factory run checks it |
| `close` | Done by a merged PR, a duplicate, or not worth doing; the call names why |
| `grill` | A product decision too big for one question; leave it in Triage for a `grilling` session |

A product call that one answer settles goes in the table as a question, with your recommended answer as the call.

Make the **mechanical** calls on every card, whatever its column:

- `close` an issue a merged PR completed (`mergedBy`), or a tracking issue whose `checklist` has no open sub-issue.
- `→ ready-for-agent` a fully specified issue whose blocker merged.
- Remove a stale label: `needs-triage` beside a `ready-*` label, `needs-info` on an answered card you route, `local-worker` once an open PR closes the issue.

Print one table, Triage calls then mechanical ones:

```markdown
**Triage**

| | Call | Item | What | Why |
| --- | --- | --- | --- | --- |
| T1 | `→ ready-for-agent` | [#97](…) | skins table on the match page | spec and data model settled |
| T2 | `close` | [#215](…) | old scorecard retry flow | done by [#294](…) |
| T3 | `→ needs-info` | [#8](…) | scorecard read accuracy | which courses misread? |
```

What is about 8 words in your own words; Why is about 5. Reply with yes or edits ("T3 → ready-for-human", "drop T2").

Done when the human has approved the table, as proposed or edited, and every approved call is applied: `gh issue edit <n> --add-label … --remove-label needs-triage`, `gh issue edit <n> --add-blocked-by <m>`, or `gh issue close <n> --comment "<why>"`. Post a `needs-info` question as a comment before labelling.

## 2. Rank

Rank every card in Ready for Agent, Ready for Human and Blocked, including the ones Triage just routed: re-read the board first.

**Priority**, the first that fits:

- **P0**: a live bug (`live-bug-report` or `bug`), or it blocks Ready work.
- **P1**: leverage (it blocks other open issues) or momentum (it continues or was unblocked by a recent merge).
- **P2**: everything else.

**Size** is the scope of the change, judged from the body and the paths it names:

- **XS**: a one-liner or a doc edit.
- **S**: one file.
- **M**: one module.
- **L**: several modules, or a migration.
- **XL**: too big for one run. Propose splitting it with `to-tickets` instead of ranking it.

A card too vague to size gets `?` and stays unsized.

A card's current Priority and Size are the default. Propose a change only for a reason you can name, such as a new blocker, a fixed bug or stale momentum. Print the unranked cards and the changes, nothing else:

```markdown
**Rank**

| | Item | What | Priority | Size | Why |
| --- | --- | --- | --- | --- | --- |
| R1 | [#101](…) | tied players share a position | P1 | S | follows [#410](…) |
| R2 | [#152](…) | authedAction wrapper for route actions | P2 → P0 | M | blocks [#415](…) |
| R3 | [#60](…) | tournament coordination planning | P2 | XL | split first |
```

Reply with yes or edits ("R1 P0", "R3 M").

Done when the human has approved the table and every approved value is set, in one call:

```bash
node .agents/skills/prioritize/board.ts set 101=P1,S 152=P0 60=P2
```

`set` then moves every card into queue order, so each column on the board reads top to bottom as allocate will offer it.

## 3. Print the queue

Re-read the board and print the ranked queue, one list per Lane (Human, Local, Factory), each card's Priority, Size and What; Blocked cards marked with their blockers. Under it, list the cards left unsized (`?`), the XL cards to split, and the cards left in Triage for a grilling.

Done when the queue is printed.
