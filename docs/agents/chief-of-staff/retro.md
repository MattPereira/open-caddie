# Start a Retro

`orca` means `$ORCA_CLI_COMMAND`, as in [chief-of-staff.md](../chief-of-staff.md#start-the-work).

A Retro runs unattended, but it has no issue to label or link and no PR, so start it with its own prompt. `<n>` is one more than the last page's number in `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`:

```bash
orca worktree create --name afk-retro-<n> --base-branch origin/main --no-parent --agent claude --prompt "/retro-remote-afk" --json
```

It [tells you](../chief-of-staff.md#let-sessions-reach-you) when its page is pushed or it can't finish. If it stopped, tell the human why, and start no other Retro until that's fixed: its runs still count as waiting. When it's done:

1. Show the human the page's run table. Each new or reopened Finding goes to explore, then waits in Needs Human with explore's comment. Once all have one, check each comment's claims against the code, and close as not planned, with the reason, each Finding that fails [the bar for a Finding](../../../.agents/skills/retro-remote-afk/SKILL.md#terms). Bring the human the rest in one message, each with its issue link and your recommendation. To fix one, comment with what they decided and swap `needs-a-human` for `agent:implement`, or start an Orca worker if it needs something [a Remote AFK run can't do](../remote-afk-limits.md). To turn one down, close it as not planned.
2. Once its session is idle, since it writes its last message after telling you, remove its worktree and local branch, as in [Merge and clean up](../chief-of-staff.md#merge-and-clean-up).
3. Count again with `pnpm retro:count`, and start the next Retro if it says so.
