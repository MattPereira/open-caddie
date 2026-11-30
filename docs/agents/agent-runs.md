# Reviewing the agent workflows' runs

Every agent workflow job (explore, implement, implement-spec's decompose and
implement, review) uploads an artifact `agent-run.<workflow>.<job>.<attempt>`,
kept 30 days, via `.github/actions/upload-agent-run`. It holds:

- `manifest.json`: workflow, job, run URL, subject (`issue 176`, `pr 312`,
  `issues 12 14`, `spec 40`, `ticket 41`), job status, session ids.
- `sessions/<project>/<session-id>.jsonl`: the job's Claude Code transcripts,
  every tool call and result. Subagents' are under
  `sessions/<project>/<session-id>/subagents/`. Paths in them start
  `/home/runner/work/open-caddie/open-caddie`, the runner's checkout.

## Retro over recent runs

```bash
pnpm agent-runs:retro                      # last 10 runs, then /retro across them
pnpm agent-runs:retro --since 7d --workflow review
pnpm agent-runs:retro 46075484519          # specific run ids
pnpm agent-runs:retro --last 5 --prompt "Where did implement waste the most tool calls?"
pnpm agent-runs:retro --pull-only          # download only
```

It downloads with `gh` into the gitignored `.agent-runs/<run-id>/`, skipping
runs already there, then starts `claude` in this checkout with a prompt that
lists each run's directory. `--prompt` replaces the opening `/retro`
instruction; the listing is still appended.
