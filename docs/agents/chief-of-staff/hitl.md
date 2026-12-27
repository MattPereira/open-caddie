# Start a HITL session

`orca` means `$ORCA_CLI_COMMAND`, as in [chief-of-staff.md](../chief-of-staff.md#start-the-work).

Name the skill in the recommendation, so the human can change it: "Next: #345, HITL with `/impeccable shape`. Go?" Use the issue's `Next: /<skill>` comment if it has one, otherwise:

| The issue                                                 | Prompt                                                                                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| has an open decision                                      | `/grill-with-docs <issue_url>`                                                                                                               |
| adds new UI: a page, flow or control whose design is open | `/impeccable shape <issue_url>`                                                                                                              |
| adds new UI whose design the issue already settles        | `/impeccable <issue_url>`                                                                                                                    |
| fixes or refines existing UI                              | `/impeccable <command> <issue_url>`, picking the command that fits the issue from the Commands table in `.agents/skills/impeccable/SKILL.md` |
| reports UI that feels wrong, with no clear fix            | `/impeccable critique <issue_url>`                                                                                                           |
| has an open state or logic question                       | `/prototype <issue_url>`                                                                                                                     |
| is too big for one session                                | `/wayfinder <issue_url>`                                                                                                                     |
| is anything else                                          | `Work on <issue_url>. Read it and its comments, then propose a plan before editing.`                                                         |

```bash
gh issue edit <n> --add-label human:in-progress --add-assignee @me
orca worktree create --name <n>-<slug> --issue <n> --base-branch origin/main --no-parent --agent claude --json   # note result.launch.outcome.handle
orca terminal wait --terminal <session_handle> --for tui-idle --timeout-ms 60000
orca terminal send --terminal <session_handle> --text "<prompt>"   # leave off --enter
```

The human drives this session, so `--no-parent` keeps it top-level instead of nested under yours, and the prompt waits unsent in its input for the human to send. A sent prompt starts the agent building without them. Tell the human the session is ready for them to start.

The session [tells you](../chief-of-staff.md#let-sessions-reach-you) when the human says the work is ready, and after each later round of changes. That message is for catching up; the human reviews the PR. Skim it for what changed direction, and check what that affects: other issues, open PRs, your own plans. The PR is the record; add a decision to the wiki only when it replaces one there or will guide work beyond this PR. Then tell the human in one line that you're caught up, adding only what needs them. When a decision conflicts with an earlier one, ask if that's intended. Review the PR only when the human asks.
