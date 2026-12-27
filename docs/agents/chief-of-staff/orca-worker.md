# Start an Orca worker

`orca` means `$ORCA_CLI_COMMAND`, as in [chief-of-staff.md](../chief-of-staff.md#start-the-work).

An Orca worker is an agent started with `worker-start`, which Orca tracks until it reports `worker_done`. Each one builds one ticket in its own worktree, in Local AFK. A subagent inside your own session also works in Local AFK but is not an Orca worker.

Load the version-matched guide first: `orca skills get orchestration`.

Put lasting instructions in the ticket, because `code-review` checks the PR against it. Then write this brief to a file outside the repo, adding only temporary instructions, such as a file to leave alone while another session edits it:

```text
Build <issue_url> by following `.agents/skills/implement/SKILL.md`, then run the AGENTS.md checks.

- If the ticket leaves a decision open, ask me and wait.
- You may run the subagents `code-review` needs.
- Open a ready PR with the `pr` skill, with `Closes #<n>`.
- Send `worker_done` only once CI is green, with the PR link. If you stop short, report it as failed, with what's left.
```

From the main checkout:

```bash
gh issue edit <n> --add-label local-afk
orca orchestration worker-start --spec-file <brief_file> --worktree new-child --name <n>-<slug> --base-branch origin/main --agent claude --json
```

The worker runs `code-review` itself, so leave `agent:review` off a PR the human will merge. One you will merge needs it: see [The bar](../chief-of-staff.md#the-bar).

Then end your turn: Orca wakes you when the worker has mail, and the guide covers messages, stops and recovery. What this project adds:

- **question**: answer it from the ticket, the docs or the code. When you can't, put it to the human word for word with your recommended answer, then reply with theirs. When it shows the ticket's premise or approach is wrong, stop the worker, take the issue out of the build queue with `gh issue edit <n> --remove-label local-afk,ready-for-agent --add-label ready-for-human`, and recommend a HITL `/grill-with-docs` for the issue.
- **worker_done**: `gh issue edit <n> --remove-label local-afk`. Then [decide who merges the PR](../chief-of-staff.md#decide-who-merges), and tell the human the outcome, the PR link and any open blockers.
- **escalation**: follow the guide's recovery for its stop reason, and tell the human.

**More work for a running worker.** Read how full its context is first, from the last line of:

```bash
orca terminal read --terminal <worker_handle> --json | jq -r '.. | strings' | grep -oE '\([0-9.]+%\)'
```

Over 50%, compact it before you send the work, so it keeps what it knows and has room for the rest:

```bash
orca terminal wait --terminal <worker_handle> --for tui-idle --timeout-ms 600000
orca terminal send --terminal <worker_handle> --text "/compact keep <what the next work needs>" --enter
orca terminal wait --terminal <worker_handle> --for tui-idle --timeout-ms 600000
```
