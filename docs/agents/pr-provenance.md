# PR provenance block

Every PR body starts with this table, then a blank line; every review verdict ends with it:

```markdown
| Issue       | Author                          | Spec    | Trace                     |
| ----------- | ------------------------------- | ------- | ------------------------- |
| Closes #<n> | [Remote AFK](<run attempt URL>) | #<spec> | [Langfuse](<session URL>) |
```

The header row names the fields, the one row under it holds their values. A column appears only when it has a value, in this order.

- **Issue**: `Closes #<issue>` as plain text in one cell, so GitHub links it as a closing keyword. Left out when the PR closes none (a review verdict, a review's fallback PR).
- **Author**: the [Lane](project-board.md#vocabulary) whose session built it:
  - Remote AFK: `[Remote AFK](<run attempt URL>)`, linking `<server>/<repo>/actions/runs/<runId>/attempts/<attempt>`
  - a supervised worker or a Chief of Staff subagent: `Local AFK`
  - the human's own session: `HITL`
- **Spec**: only on a spec ticket.
- **Trace**: the run's Langfuse session. Remote AFK only, and only when the `LANGFUSE_PROJECT_ID` repo variable is set; local builds have none until [#516](https://github.com/MattPereira/open-caddie/issues/516).

Workflows render it with `.github/actions/provenance-block`.
