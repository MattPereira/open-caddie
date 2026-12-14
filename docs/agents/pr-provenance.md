# PR provenance block

Every PR body starts with this table, then a blank line; every review verdict ends with it:

```markdown
| Provenance |                           |
| ---------- | ------------------------- |
| **Issue**  | Closes #<issue>           |
| **Lane**   | <lane>                    |
| **Spec**   | #<spec>                   |
| **Trace**  | [Langfuse](<session URL>) |
```

- **Issue**: the issue the PR closes. Keep `Closes #<issue>` as plain text in one cell so GitHub links it as a closing keyword. Drop the row when the PR closes none (a review verdict, a review's fallback PR).
- **Lane**: the board's Lane that built it ([project-board.md](project-board.md)):
  - Factory: `Factory · [run <runId>/<attempt>](<run URL>)`
  - Local Worker: ``Local · Orca `<worktree name>` ``
  - the human's own session: `Human`
- **Spec**: only on a spec ticket.
- **Trace**: the run's Langfuse session. Factory only, and only when the `LANGFUSE_PROJECT_ID` repo variable is set; Local Lanes have none until [#516](https://github.com/MattPereira/open-caddie/issues/516).

Workflows render it with `.github/actions/provenance-block`.
