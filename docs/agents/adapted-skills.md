# Adapted skills

Terms:

- **Installed skill**: a skill the `skills` CLI manages, listed in `skills-lock.json`. `npx skills update` overwrites it, and `install --frozen-lockfile` fails if its files differ from the lock's `computedHash`, so its files stay exactly as installed.
- **Adapted skill**: a skill copied from another author's repo into `.agents/skills/<name>/` and rewritten for Open Caddie. We own it. It is absent from `skills-lock.json`, and its `UPSTREAM.md` records where it came from.
- **Upstream**: the original skill in the author's repo, at the commit `UPSTREAM.md` records.

This covers adapting a skill from an app repo. Changing a skill from a skills repo (mattpocock/skills, neondatabase/agent-skills) has no workflow yet: settle one when the first such change comes up.

## Adapting a skill

1. Copy the upstream files you draw on into `.agents/skills/<name>/`, and link `.claude/skills/<name>` to it like the other skills. Keep the upstream name unless it clashes with an installed skill or the adapted skill does a different job.
2. Rewrite them for this repo.
3. Add `UPSTREAM.md` from the [template](#upstreammd-template), with the synced-to commit set to the commit you copied from.

## Checking upstream

A Retro runs this for every `.agents/skills/*/UPSTREAM.md`. You can also run it any time.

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
