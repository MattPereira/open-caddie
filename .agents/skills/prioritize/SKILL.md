---
name: prioritize
description: Route the board's Triage column, then give every Ready and Blocked card a Priority and a Size.
disable-model-invocation: true
---

# Prioritize

`/prioritize` runs both phases, Triage first, because Triage feeds Rank. `/prioritize triage` or `/prioritize rank` runs one.

Move a card by changing its labels (`docs/agents/project-board.md`). Priority and Size have no label; `board.ts set` writes them.

Every issue or PR number you print is a Markdown link to it.

## Read the board

```bash
node .agents/skills/prioritize/board.ts read            # add --pretty to read it yourself
```

It does the board I/O, so you spend your tokens on judgement only. It prints every open card in queue order, plus `recentMerges`: the PRs merged in the last 14 days and the issues each closed. When an excerpt isn't enough to judge a card, read the full bodies and human comments, in parallel:

```bash
node .agents/skills/prioritize/board.ts bodies <n>...
```

## 1. Triage

Make one call for every card in the Triage column. Skip a `needs-info` card unless it is `answered`: a non-bot comment came after the label went on. Agent comments posted from the human's account count too, so read the comment before routing.

Before proposing calls, have a read-only subagent check every Triage card against the code: does its premise still hold, does an existing guard already cover it, is its proposed fix buildable as written, does it need anything [a Remote AFK run can't do](../../../docs/agents/remote-afk-limits.md), even if only implied? Base each call on its findings, not the body alone; `→ agent:explore` is for a card that read can't settle. A card that hits a Remote AFK limit is still `→ ready-for-agent` when an agent on the human's machine can build it; name the limit in Why.

| Call | When |
| --- | --- |
| `→ ready-for-agent` | Specified well enough for an agent to build without asking |
| `→ ready-for-human` | The human has to drive it: building it, or a product decision too big for one question (`/grilling`), or a loose idea too big for one session (`/wayfinder`); Why names the session |
| `→ ready-for-*` + `blocked by #n` | Buildable after open work; add the native blocker so the board shows it Blocked |
| `→ needs-info` | Missing something only the reporter can supply; the call carries the question |
| `→ agent:explore` | The call depends on what the code does; a Remote AFK run checks it |
| `close` | Done by a merged PR, a duplicate, or not worth doing; the call names why |

A product call that one answer settles goes in the table as a question, with your recommended answer as the call.

Make the **mechanical** calls on every card, whatever its column:

- `close` an issue a merged PR completed (`mergedBy`), or a tracking issue whose `checklist` (its `- [ ] #n` sub-issues) has no open sub-issue.
- `→ ready-for-agent` a fully specified issue whose blockers all closed (`closedBlockers`, no open `blockedBy`).
- Remove a stale label: `needs-triage` beside a `ready-*` label, `needs-info` on an answered card you route, `local-afk` once an open PR closes the issue.

Category labels (`bug`, `enhancement`) stay as they are. Print one table, Triage calls then mechanical ones:

```markdown
**Triage**

| | Call | Item | What | Why |
| --- | --- | --- | --- | --- |
| T1 | `→ ready-for-agent` | [#97](…) | skins table on the match page | spec and data model settled |
| T2 | `close` | [#215](…) | old scorecard retry flow | done by [#294](…) |
| T3 | `→ needs-info` | [#8](…) | scorecard read accuracy | which courses misread? |
```

What is about 8 words in your own words; Why is about 5. Reply with yes or edits ("T3 → ready-for-human", "drop T2").

Done when the human has approved the table, as proposed or edited, and every approved call is applied: `gh issue edit <n> --add-label … --remove-label needs-triage`, `gh issue edit <n> --add-blocked-by <m>`, or `gh issue close <n> --comment "<why>"`. Post a `needs-info` question as a comment before labelling, and on a `ready-for-human` card routed to a session, a one-line comment naming it (`Next: /wayfinder`).

## 2. Rank

Rank every card in Ready for Agent, Ready for Human and Blocked, including the ones Triage just routed: re-read the board first.

**Priority**, the first that fits:

- **P0**: a live bug (`live-bug-report`, or a `bug` hitting production), or it blocks a P0.
- **P1**: leverage (it blocks other open issues) or momentum (it continues or was unblocked by a merge in `recentMerges`).
- **P2**: everything else.

**Size** is the scope of the change, judged from the body and the paths it names, without opening the code:

- **XS**: a one-liner or a doc edit.
- **S**: one file.
- **M**: one module.
- **L**: several modules, or a migration.
- **XL**: too big for one run. Propose splitting it with `to-tickets` and leave it unranked; its children get ranked once they exist. A card routed to `/wayfinder` is the exception: that session is its split, so give it a Priority.

A card too vague to size gets `?` and stays unranked.

**Batches**: a run's fixed cost (docs, install, checks, review, CI) dwarfs an XS change, so propose a batch for two or more XS Ready for Agent cards in one area (one module or directory). A batch is one new ticket, sized S, that one run builds in one PR; it needs an issue of its own because a Remote AFK run takes one ticket.

Rankings are sticky: every session plans its work from them. A card's current Priority and Size are the default; propose a change only for a reason you can name, such as a new blocker, a fixed bug or stale momentum. Print the unranked cards and the changes, nothing else:

```markdown
**Rank**

| | Item | What | Priority | Size | Why |
| --- | --- | --- | --- | --- | --- |
| R1 | [#101](…) | tied players share a position | P1 | S | follows [#410](…) |
| R2 | [#152](…) | authedAction wrapper for route actions | P2 → P0 | M | blocks [#415](…) |
| R3 | [#143](…) | guests in Club Tournaments | — | XL | split first |
| B1 | [#120](…) [#121](…) [#125](…) | three fixes in `src/modules/scoring` | P1 | S | batch |
```

Reply with yes or edits ("R1 P0", "R3 M", "drop B1").

Done when the human has approved the table and every approved value is set, in one call:

```bash
node .agents/skills/prioritize/board.ts set 101=P1,S 152=P0
```

Apply each approved batch before that call:

1. `gh issue create --label ready-for-agent`, titled by the area, with one `## #<n>: <title>` section per member: its body plus any comment that corrects the fix (such as a Triage code check).
2. Close each member: `gh issue comment <n> --body "Folded into #<batch>"`, then `gh issue close <n>`.
3. Put the batch in the `set` call as `<batch>=<highest member Priority>,S`. board-sync adds a new issue to the board seconds after it opens; until then `set` fails with `isn't on the board`.

## 3. Print the queue

Re-read the board and print the ranked queue, one list per Lane (HITL, Local AFK, Remote AFK), each card's Priority, Size, age and What; Blocked cards marked with their blockers. Under it, list the cards left unsized (`?`) and the XL cards to split.

Done when the queue is printed.
