# Reviewing the agent workflows' runs

Every agent workflow job (explore, implement, implement-spec's decompose and
implement, review) uploads an artifact `remote-agent-run.<workflow>.<job>.<attempt>`,
kept 30 days, via `.github/actions/upload-remote-agent-run`. It holds:

- `manifest.json`: workflow, job, run URL, subject (`issue 176`, `pr 312`,
  `issues 12 14`, `spec 40`, `ticket 41`), job status, session ids.
- `sessions.tar.gz.age`: `sessions/`, age-encrypted to the public key in
  `.github/actions/upload-remote-agent-run/recipients.txt`. The repository is
  public, so anyone can download its artifacts, and GitHub masks secrets in
  logs but not in artifacts.

`pnpm remote-agent-runs:retro` decrypts it in place to:

- `sessions/<project>/<session-id>.jsonl`: the job's Claude Code transcripts,
  every tool call and result. Subagents' are under
  `sessions/<project>/<session-id>/subagents/`. Paths in them start
  `/home/runner/work/open-caddie/open-caddie`, the runner's checkout.

## Retro over recent runs

```bash
pnpm remote-agent-runs:retro                      # last 10 runs, then /retro across them
pnpm remote-agent-runs:retro --since 7d --workflow review
pnpm remote-agent-runs:retro 46075484519          # specific run ids
pnpm remote-agent-runs:retro --last 5 --prompt "Where did implement waste the most tool calls?"
pnpm remote-agent-runs:retro --pull-only          # download only
```

It downloads with `gh` into the gitignored `.remote-agent-runs/<run-id>/`, skipping
runs already there, then starts `claude` in this checkout with a prompt that
lists each run's directory. `--prompt` replaces the opening `/retro`
instruction; the listing is still appended.

## The key

Decrypting needs [age](https://github.com/FiloSottile/age) and the private
key, read from `~/.config/age/remote-agent-runs.txt` or
`REMOTE_AGENT_RUNS_AGE_KEY`. Only the maintainer holds it; CI holds only the
public key, so it can encrypt but never decrypt. If the key is lost or leaks,
make a new pair and replace `recipients.txt`; artifacts encrypted to the old
key are unreadable, which costs at most 30 days of runs.

```bash
age-keygen -o ~/.config/age/remote-agent-runs.txt
age-keygen -y ~/.config/age/remote-agent-runs.txt > .github/actions/upload-remote-agent-run/recipients.txt
```

The workflows use the action from main, so a change to it or to
`recipients.txt` takes effect only once merged.
