# PR provenance block

Every PR body starts with this block, one line per item, then a blank line:

```markdown
- **Closes #<issue>**
- **Lane** <lane>
- **Trace** [Langfuse](<session URL>)
```

- **Closes**: the issue the PR closes. Keep `#<issue>` inside the bold: GitHub doesn't link `**Closes** #<issue>` as a closing keyword. Drop the line when it closes none.
- **Lane**: the board's Lane that built it ([project-board.md](project-board.md)):
  - Factory: `Factory · [run <runId>/<attempt>](<run URL>)`
  - Local Worker: `Local · Orca <worktree name>`
  - the human's own session: `Human`
- **Trace**: the run's Langfuse session. Factory only, and only when the `LANGFUSE_PROJECT_ID` repo variable is set; Local Lanes have none until [#516](https://github.com/MattPereira/open-caddie/issues/516).

On a spec ticket, a `- **Spec** #<spec>` line follows Closes. A review verdict ends with the same block, without Closes.

Workflows render it with `.github/actions/provenance-block`.
