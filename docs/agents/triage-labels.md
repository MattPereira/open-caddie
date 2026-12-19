# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Before you apply `ready-for-agent`, check the issue against [what a Remote AFK run can't do](../../.agents/skills/create-issue/SKILL.md#what-a-remote-afk-run-cant-do). When it hits a limit, add the `**Not Remote AFK:**` line to its body; the label stays the same if an agent on the human's machine can do it.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.
