---
name: retro-remote-afk
description: Run a Retro over every Remote Agent Run not yet retroed, or read specific runs by id.
disable-model-invocation: true
---

# Retro Remote AFK

With no arguments, run a Retro: steps 1 to 5. With run ids, pull them (`pull.ts <run-id> ...`), read them as in step 2 and answer what happened. That isn't a Retro, so write no page.

## Terms

- **Run attempt**: one attempt of a CI agent workflow run, written `<run-id>/<attempt>` (e.g. `48160188274/1`), covering every job in it.
- **Retro**: one pass, with the maintainer, over every run attempt no earlier Retro covered. It leaves one dated page in the private Chief of Staff wiki, `~/Code/home/wiki/solo/open-caddie/retros/remote-afk/`.
- **Finding**: a recurring or severe problem in how agents work, seen in any [Lane](../../../docs/agents/project-board.md#vocabulary). Each is one GitHub issue labelled `retro-finding`, which collects evidence as comments. Closed as completed means fixed; closed as not planned means rejected.

## 1. Pull

```bash
git -C ~/Code/home pull --rebase --autostash   # other sessions leave unsaved edits there
node .agents/skills/retro-remote-afk/pull.ts --not-retroed
```

It prints each run's directory, subject, status and URL. Keep the list for step 5. If it prints `Every Remote Agent Run is retroed.`, tell the maintainer and stop. If the age key is missing, see [KEY.md](KEY.md).

Then read what earlier Retros left:

- every page in the wiki's `solo/open-caddie/retros/remote-afk/`: its seen-once items (older pages split them into quirks and rule requests)
- every Finding: `gh issue list --label retro-finding --state all --limit 200 --json number,title,state,stateReason,body,comments`

## 2. Read the runs

Read every run's `timeline.txt`, an issue's implement and review runs together, and check what review caught that implement missed. Search the raw transcripts under `sessions/` only for the detail behind a timeline line: they are mostly system prompts and screenshots.

Each review verdict also lists rules the reviewer wanted and could not find. Collect them from the PR:

```bash
gh pr view <pr> --json comments --jq '.comments[].body + "\n---"' | awk '/^## Rules this review wanted/{f=1} /^---$|^## Evidence/{f=0} f'
```

Drop a wanted rule that exists by now in a standard, skill, lint rule or check.

## 3. Rank

Problems you saw and rules reviewers wanted climb one ladder. Match them by meaning, not wording. Before counting a problem's runs, search every timeline and transcript in the archive (the directory `pull.ts` prints) for it: an earlier Retro may have missed it.

- **Seen once**: goes on the Retro page.
- **Seen twice**, in this Retro or an earlier one: a new Finding.
- **Severe** (broke main, leaked a secret or player data, ran up cost): a new Finding, even from one run.
- **Already a Finding**: new evidence on its issue. If it was fixed, the fix didn't hold, so reopen it. If it was rejected, it stays closed.

## 4. Settle the Findings

Read the code or doc each fix would change, then give the maintainer a short brief per new or reopened Finding:

1. **Cost**: how many runs it hit, and what it cost them.
2. **Options**: 2 or 3, including "leave it", each naming the file it changes.
3. **Recommendation**: which one, and why.

Bring only Findings; seen-once items go straight to the page. Once every Finding has an answer, file them:

- **New**: an issue labelled `retro-finding` with the problem, the evidence, the chosen fix and a "Done when". Rank and label it as in [Rank at filing](../../../docs/agents/chief-of-staff.md#rank-at-filing).
- **New, but "leave it"**: file it with the reason and only the `retro-finding` label, then `gh issue close <n> --reason "not planned"`, so later Retros find the rejection.
- **New evidence**: a comment on the issue.

Write evidence as one line per run, saying what it showed, since artifacts expire after 90 days:

```markdown
- [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1), review of PR #445: ...
```

Issues are public: paraphrase the transcripts, and keep out secrets and player data.

## 5. Write the Retro page

`~/Code/home/wiki/solo/open-caddie/retros/remote-afk/<yyyy-mm-dd>.md` (add `-2` for a second Retro that day):

```markdown
---
date: 2026-12-08
runs:
  - 48160188274/1
  - 48158091987/1
---

# Retro 2026-12-08

## Seen once

### [PR #445](https://github.com/MattPereira/open-caddie/pull/445), [48160188274/1](https://github.com/MattPereira/open-caddie/actions/runs/48160188274/attempts/1)

- Problem: ...
- Rule wanted: ...
```

`runs` is what marks run attempts retroed: list exactly the ones step 1 returned. Give each PR one heading, or each run when it has no PR, with its items as bullets.

Commit and push the page, following the wiki's `README.md`. The Retro is done when `pull.ts --not-retroed` returns none of the attempts it covered, and every Finding is an issue.
