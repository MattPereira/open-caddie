# PR provenance block

Every PR body and every automated review's verdict starts with this table, then a blank line:

```markdown
| Issue       | Author                          | Spec    | Trace                     |
| ----------- | ------------------------------- | ------- | ------------------------- |
| Closes #<n> | [Remote AFK](<run attempt URL>) | #<spec> | [Langfuse](<session URL>) |
```

The header row names the fields, the one row under it holds their values. A column appears only when it has a value, in this order.

- **Issue**: `Closes #<issue>` as plain text in one cell, so GitHub links it as a closing keyword. Left out when the PR closes none (a review verdict, a review's fallback PR).
- **Author**: the [Lane](project-board.md#board-terms) whose session built it:
  - Remote AFK: `[Remote AFK](<run attempt URL>)`, linking `<server>/<repo>/actions/runs/<runId>/attempts/<attempt>`
  - an Orca worker or a Chief of Staff subagent: `Local AFK`
  - the human's own session: `HITL`
- **Spec**: only on a spec ticket.
- **Trace**: the transcript behind the PR.
  - Remote AFK: the run's Langfuse session, only when the `LANGFUSE_PROJECT_ID` repo variable is set
  - Local AFK and HITL: `` `<session ID>` ``, the value of `$CLAUDE_CODE_SESSION_ID` in the session that writes the PR body; left out when that is empty, as in a Codex worker. The transcript is `~/.claude/projects/*/<session ID>.jsonl` on the machine that built it. A subagent may show its parent's ID: its transcript is stored with the parent's.

Workflows render it with `.github/actions/provenance-block`.
