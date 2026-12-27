# Local session

## Tell the Chief of Staff

`pnpm chief:tell` is the sanctioned channel, not a way around a blocked SendMessage tool.

In a human-led session, when the human says the work is ready, and after each later round of changes:

```bash
pnpm chief:tell --subject 'Done: <ticket or PR>' --body '<link, what changed, what the human decided that differs from the issue, and what is left>'
```

In any local session but the Chief of Staff's own, when the environment costs you a retry or a workaround (a failed command, a stale database, a tool that didn't work), once per problem, then carry on without waiting for a reply:

```bash
pnpm chief:tell --subject 'Trouble: <what failed>' --body '<ticket or PR, the error, and what you did instead>'
```

## Upload a PR's screenshots

In any local session that opens or edits a PR with screenshots, upload them yourself, since only a Remote AFK run has a workflow that does. Give `gh pr create` or `gh pr edit` one `--attach /tmp/evidence/<file>.png` per image: it swaps that path in the PR body for the image's URL.
