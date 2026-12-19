---
name: create-issue
description: Filing a GitHub issue in this repo. Use before any `gh issue create`, including when another skill publishes tickets or a spec.
---

# Create an issue

When another skill sent you here with its own labels or body format, keep those and take only steps 1, 3 and 5 from this one.

1. **Search** open and closed issues for the same problem: `gh issue list --state all --search "<words>"`. On a match, comment there with what's new instead of filing.
2. **Read the code** the issue touches. Fill the gaps you can from the code, the docs or the human's past decisions, and write the answers into the issue.
3. **Check it against [what a Remote AFK run can't do](../../../docs/agents/remote-afk-limits.md)**, covering every done-when and what the docs for that area require of such a change. When it hits a limit, keep the issue whole and say so in the body:

   ```markdown
   **Not Remote AFK:** edits `lint-staged.config.mjs`, since the new check belongs in the pre-commit hook.
   ```

4. **Pick its label**:

   | The issue | Label |
   | --- | --- |
   | An agent can build it without asking, in any Lane | `ready-for-agent` |
   | Only the human can fill a gap or do the work; the body states the question | `ready-for-human` |
   | You haven't read its code | `needs-triage`, with no Priority or Size |

5. **Create it**: `gh issue create --title "..." --label <label> --body "..."`. Use a heredoc for multi-line bodies.
6. **Rank it**. Give each `ready-*` issue a Priority and a Size, defined in [prioritize](../prioritize/SKILL.md#2-rank): `node .agents/skills/prioritize/board.ts set <n>=P1,S`. A new issue takes a few seconds to reach the board; until then `set` fails with `isn't on the board`.
7. **Report** the link, label, Priority and Size in one line the human can overrule.

## Findings

A problem in how agents work, in any Lane, is a [Finding](../retro-remote-afk/SKILL.md#terms) once it clears the bar defined there; below it, file nothing. Search `gh issue list --label retro-finding --state all`. On a match, comment with the new evidence, and reopen the issue if its fix didn't hold, or if it was rejected and has [got worse](../retro-remote-afk/SKILL.md#3-rank) since. Otherwise file it with that label as well.
