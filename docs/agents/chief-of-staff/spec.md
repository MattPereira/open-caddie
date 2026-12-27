# Split and run a spec

## Split a spec

You and the human split each spec in your session, because the cut decides how much runs in parallel and you are who later sees how it went. A HITL session that writes a spec stops at the spec: say so in its prompt.

Follow [to-tickets](../../../.agents/skills/to-tickets/SKILL.md), with these additions:

- **Start from the fewest tickets.** Each is one PR worth merging on its own. Fold two that only make sense together or rewrite the same code. The queue takes at most 8.
- **Guess each ticket's peak context** from past builds of a similar diff, and aim for about 100k tokens. Split one likely to pass 150k, the [smart zone](../../../.agents/skills/ask-matt/SKILL.md).
- **Show the human** each ticket with what it waits for, who builds it and its guess, and wait for their yes.
- **File each ticket** as a sub-issue of the spec with its blocked-by links, checked against [what a Remote AFK run can't do](../remote-afk-limits.md). Once all are filed, give each the `spec:<spec>` label, which lets its close wake the queue, and one of these:

  | The ticket                     | Label             | First line of its body                 |
  | ------------------------------ | ----------------- | -------------------------------------- |
  | The factory can build it       | `agent:queued`    |                                        |
  | It hits a Remote AFK limit     | `ready-for-agent` | `**Not Remote AFK:** <reason>`         |
  | It is a breaking schema change | `ready-for-human` | `**Breaking schema change:** <change>` |

- **Comment on the spec** with the guesses and why you cut it there.

Then ask the human for their go to add `agent:implement-spec` to the spec, which starts every ticket that can start. A spec labelled with no sub-issues is split by the workflow instead, with nobody checking the cut first.

When the spec closes, comment each ticket's actual peak context beside its guess, and tell the human what to cut differently next time.

## A running spec

A spec runs from when the human labels it `agent:implement-spec` until it closes. The label is their go for the spec's Orca tickets, so start those without asking. Its HITL tickets still wait for their go.

Start the check when a spec gets the label, from the main checkout, as a background command, so that its exit wakes you:

```bash
node scripts/chief/watch-spec.ts
```

It finds the spec by its label, and exits at once if none is running. Otherwise it exits when an [Orca worker](orca-worker.md) ticket can start, a breaking schema change needs its chain, a PR for the spec conflicts, a PR for the spec gets a review verdict (passing or failing), a ticket is labelled `agent:blocked`, the spec closes, or GitHub keeps failing. Each time it wakes you:

1. Run the restart command it printed, in the background again, before you act. Its `--known` list keeps the check from waking you again for what it just told you. A new session has no list, so its first check reports everything outstanding.
2. Rank the spec's new `**Not Remote AFK:**` and `**Breaking schema change:**` tickets, including those still waiting on a blocker: `node .agents/skills/prioritize/board.ts set <n>=<priority>,<size>`. Give one that holds up others a higher Priority than the rest.
3. Act on what it named:
   - **Can start**: start it, in queue order.
   - **Needs its expand-contract chain**: if the ticket has sub-issues, the chain is already drafted, so only check whether the human still has to confirm it. Otherwise draft it as in [Planning a schema change](../../../.agents/skills/database-migrations/SKILL.md#planning-a-schema-change), with this ticket as the parent. Point each ticket it blocks at the step that ticket needs instead: `gh issue edit <n> --add-blocked-by <step> --remove-blocked-by <this ticket>`.
   - **Conflicts**: rebase the PR onto `origin/main` in an Orca worktree on its branch and `git push --force-with-lease`. Then add `agent:review` to it if you will merge it, since the rebase rewrote the commits its review covered. If its worker is still running, ask the worker to rebase instead. A HITL ticket's PR follows step 5 of [Merge and clean up](../chief-of-staff.md#merge-and-clean-up).
   - **Has a review verdict**: follow [Decide who merges](../chief-of-staff.md#decide-who-merges). A second review of the same PR wakes you again; a push without one doesn't.
   - **`agent:blocked`**: find out why from the ticket's last comment and its logs. Once that's fixed, take the label off to retry it, or for a step of a chain, retry it as its last comment says. Tell the human if the fix needs their decision.
