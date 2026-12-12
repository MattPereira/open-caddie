# Adapted skills

Terms:

- **Installed skill**: a skill the `skills` CLI manages, listed in `skills-lock.json`. `npx skills update` overwrites it, and `install --frozen-lockfile` fails if its files differ from the lock's `computedHash`, so its files stay exactly as installed.
- **Adapted skill**: a skill copied from another author's repo into `.agents/skills/<name>/` and rewritten for Open Caddie. We own it. It is absent from `skills-lock.json`, and its `UPSTREAM.md` records where it came from.
- **Upstream**: the original skill in the author's repo, at the commit `UPSTREAM.md` records.
- **Tweaked skill**: an installed skill whose source is our fork of a skills repo, with a change small enough to keep merging upstream into it. The fork's `open-caddie` branch holds the change; `skills-lock.json` records the fork as `source` and `open-caddie` as `ref`.

Adapt a skill from an app repo, or when the change is a rewrite. Tweak a skill from a skills repo (mattpocock/skills, neondatabase/agent-skills) when the change is a few lines.

## Tweaking an installed skill

Every `mattpocock/skills` skill installs from our fork, [`MattPereira/skills`](https://github.com/MattPereira/skills), whether tweaked or not, so they all stay on one version. Its `main` mirrors upstream. Its `open-caddie` branch is `main` plus one commit per tweak; never commit to `main`.

1. In a clone of the fork, check out `open-caddie`, make the change, commit it as `<skill>: <what> (open-caddie)` and push.
2. In this repo, run `npx skills update <skill>`. Install a skill new to this repo with `npx skills add 'MattPereira/skills#open-caddie' --skill <skill> -a claude-code codex -y`, so it lands in `.agents/skills` with a `.claude/skills` link.
3. Commit the skill's files and `skills-lock.json`.

Keep a tweak to added lines where you can: an added line merges cleanly, while an edited upstream line conflicts whenever upstream edits it too. Skills installed flat in `.agents/skills` reach each other at `../<name>/SKILL.md`, so upstream's relative paths need no tweak.

Never edit a tweaked skill in `.agents/skills`: `npx skills install` restores it to the lock's files.

## Pulling upstream into the fork

Run on request.

1. `gh repo sync MattPereira/skills` brings the fork's `main` up to upstream.
2. In the fork's clone, merge `origin/main` into `open-caddie`. On a conflict, keep the intent of our tweak against upstream's new text, and drop a tweak upstream has made redundant. Push.
3. In this repo, run `npx skills update -p -y --source MattPereira/skills` (without `--source` it updates every skills repo), then commit the changed skills and `skills-lock.json`.

## Adapting a skill

1. Copy the upstream files you draw on into `.agents/skills/<name>/`, and link `.claude/skills/<name>` to it like the other skills. Keep the upstream name unless it clashes with an installed skill or the adapted skill does a different job.
2. Rewrite them for this repo.
3. Add `UPSTREAM.md` from the [template](#upstreammd-template), with the synced-to commit set to the commit you copied from.

## Checking upstream

Run on request, for one adapted skill or every `.agents/skills/*/UPSTREAM.md`.

1. Run the check command in `UPSTREAM.md`. It lists the upstream commits that touched the skill since the synced-to commit (the synced-to commit itself may close the list), diffs each drawn-from file, lists the skill directory's top level, and prints upstream's HEAD SHA last. A name in that listing missing from "Drawn from" is a new upstream file: read it. It diffs file by file because the GitHub compare API returns at most 300 files, which truncates any busy repo. Re-read the sync log's open notes alongside the diff.
2. Sort each change:
   - **Take**: port it, adapted to our version. If it changes something we diverged on and you still take it, update that divergence's why.
   - **Skip**: our divergence or dropped item still holds against it, or it applies only to upstream's repo.
   - **Note**: undecided. Record it in the sync log; the next check re-reads it.
3. Set the synced-to commit to the HEAD SHA the check printed, even when you take nothing, and add a dated log line listing what you took, skipped and noted.

## `UPSTREAM.md` template

````markdown
# Upstream

Adapted skill: before editing it or syncing upstream, read [adapted-skills.md](../../../docs/agents/adapted-skills.md).

|                 |                                    |
| --------------- | ---------------------------------- |
| Repo            | `<owner>/<repo>`                   |
| Skill directory | `<path/to/skill>`                  |
| Adapted from    | `<full commit SHA>` (<YYYY-MM-DD>) |
| Synced to       | `<full commit SHA>`                |
| Author          | <copyright holder>                 |
| License         | <SPDX id>                          |

Drawn from: `<file>`, `<file>`, ...

## Check

```bash
R=<owner>/<repo>; D=<path/to/skill>; S=<synced-to SHA>
since=$(gh api "repos/$R/commits/$S" --jq .commit.committer.date)
gh api "repos/$R/commits?path=$D&since=$since" --jq '.[] | .sha[:11] + " " + (.commit.message | split("\n")[0])'
H=$(gh api "repos/$R/commits/HEAD" --jq .sha)
for f in <each drawn-from file, relative to $D>; do
  diff -u --label "$f@$S" --label "$f@$H" \
    <(gh api -H 'Accept: application/vnd.github.raw' "repos/$R/contents/$D/$f?ref=$S") \
    <(gh api -H 'Accept: application/vnd.github.raw' "repos/$R/contents/$D/$f?ref=$H")
done
gh api "repos/$R/contents/$D?ref=$H" --jq '.[] | .name'
echo "$H"
```

## Divergences

### `<upstream file>`

- <what changed> → <why>

### Dropped

- <upstream content removed> → <why>

## Sync log

- <YYYY-MM-DD> synced to `<short SHA>`: took ..., skipped ..., noted ...

## License

<full license text, including upstream's copyright line>
````
