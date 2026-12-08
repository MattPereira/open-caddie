---
name: remote-agent-runs
description: Remote Agent Runs, the CI agent workflows' recorded sessions. Use when fetching or reading them, asking what happened in a past run, or doing a retro of one or more runs.
---

# Remote Agent Runs

Every agent workflow job (explore, implement, implement-spec's decompose and implement, review) uploads an artifact `remote-agent-run.<workflow>.<job>.<attempt>`, kept 90 days, via `.github/actions/upload-remote-agent-run`.

## Pull

```bash
node .agents/skills/remote-agent-runs/pull.ts                     # last 10 runs
node .agents/skills/remote-agent-runs/pull.ts --since 7d --workflow review
node .agents/skills/remote-agent-runs/pull.ts 46075484519         # specific run ids
node .agents/skills/remote-agent-runs/pull.ts --not-retroed       # every run attempt no Retro lists
```

It downloads into the shared archive `~/.local/share/open-caddie/remote-agent-runs/` (under `$XDG_DATA_HOME` if set; `REMOTE_AGENT_RUNS_DIR` overrides it), outside every worktree, decrypts, and prints each run's directory with its workflow, job, subject, status, finish time and run URL. Runs already pulled are skipped; a re-run's new attempt is fetched.

`--not-retroed` takes only the run attempts no page in `docs/factory/wiki/retros/` lists, and warns of each that expires within 14 days.

Decrypting needs the maintainer's age key. When pull reports it missing, see [KEY.md](KEY.md).

## Layout

`<archive>/<run-id>/remote-agent-run.<workflow>.<job>.<attempt>/` holds:

- `manifest.json`: workflow, job, run URL, subject (`issue 176`, `pr 312`, `issues 12 14`, `spec 40`, `ticket 41`), job status, session ids.
- `timeline.txt`: one line per prompt, assistant message, tool call and result, cut to 200 characters, `ERROR` on failed results. Subagents follow their session, each under its own heading.
- `sessions/<project>/<session-id>.jsonl`: the raw Claude Code transcripts. Subagents' are under `sessions/<project>/<session-id>/subagents/`. Paths in them start `/home/runner/work/open-caddie/open-caddie`, the runner's checkout of this repo.

## Reading a run

Start with `timeline.txt`: it shows where the run spent its tool calls and where it went wrong. Open the raw `.jsonl` only for the detail behind a line, searching it for that line's text or tool call: it is mostly system prompts and base64 screenshots.

## Several runs

Rank findings by how many runs show them. A quirk of one run is noise unless severe.

For a Retro, follow [docs/factory/retro.md](../../../docs/factory/retro.md).
