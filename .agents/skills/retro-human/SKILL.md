---
name: retro-human
description: Draft a Human Retro, one short page on a day's work.
disable-model-invocation: true
---

# Human Retro

A **Human Retro** is one short page on one day of Matt's work on Open Caddie. You supply the **evidence**; he judges the day. The argument is a date (`yyyy-mm-dd`, Pacific); without one, it's yesterday.

Pages live in the private Chief of Staff wiki, `~/Code/home/wiki`, at `solo/open-caddie/retros/human/<date>.md`. Follow the wiki's `README.md` for committing and pushing: other sessions share that checkout. This repo is public: the page and the conversations stay out of it.

If the page already exists, just show it.

## 1. Draft

Hand this step to one subagent with a fresh context, so the conversations stay out of yours. Give it the date, the path to this file, and the instruction to do step 1 only and return the page.

Gather the day:

```bash
node .agents/skills/retro-human/conversations.ts <date>      # writes a file and names it: read all of it, in parts
git fetch origin main
TZ=America/Los_Angeles git log origin/main --since="<date> 00:00" --until="<date> 23:59:59" --format='%h %ad %s' --date=format-local:%H:%M
gh issue list --state all --limit 200 --search "created:<day>" --json number,title,createdAt
gh issue list --state closed --limit 200 --search "closed:<day>" --json number,title,stateReason,closedAt
gh pr list --state closed --limit 200 --search "is:unmerged closed:<day>" --json number,title,closedAt
TZ=America/Los_Angeles git -C ~/Code/home log -p --since="<date> 00:00" --until="<date> 23:59:59" -- wiki
```

`<day>` is the Pacific day as a GitHub range with its UTC offset, such as `2026-12-14T00:00:00-08:00..2026-12-14T23:59:59-08:00` (`-07:00` in summer). Open a PR or issue when its title doesn't settle a claim.

In the wiki log, skip `ec9972a` and `5f6ecd4` (2026-12-15): they moved old pages into this wiki, so those pages show up as new.

In the conversations, a session's first `MATT` message may have been written by the session that launched it, so quote Matt only from later messages or the Chief of Staff's session.

With no conversations and no merges, there is no page: say so and stop.

Write the page:

```markdown
# <date>

## Focus

- ...

## Decisions

- ...

## Reversals

- <what landed> ([#123](https://github.com/MattPereira/open-caddie/pull/123)) became <what replaced it> ([#130](https://github.com/MattPereira/open-caddie/pull/130)). <what would have caught it>.

## Discoveries

- ...
```

- **Focus**: what was the day about? Group the day into two or three themes, one bullet each; a list of merges is not an answer.
- **Decisions**: what's worth remembering in a month? One decision per bullet.
- **Reversals**: what did we undo, and what would have caught it sooner? Count only work that had landed or been settled (merged, decided, or written in a spec) before it was undone or replaced. An idea dropped mid-conversation isn't one. When new facts caused the change, say that. List at most three, the most costly first.
- **Discoveries**: what did we learn about working together? At most two, each with the moment that showed it, quoting Matt where his words carry it.

The whole page reads in a minute: every section is a title followed by bullets, one point per bullet, one or two sentences each. "Nothing" is a fine answer. Every claim links its evidence: a PR, issue or commit, or a wiki page by relative path. A claim that rests only on a conversation gives its time instead, like "(14:05)". State what happened and leave out praise and verdicts on the day.

The draft is done when every reversal has both halves, what landed and what replaced it, checked against git or the conversation. Return the page, then the reversals you left out, one line each.

## 2. Save and show

Commit and push the page. Add a line for `retros/human/` to `solo/open-caddie/index.md` if it has none; single pages aren't indexed. Then show Matt the whole page and the reversals left out. If he corrects something, fix the page and push again.
