# Adapted skills

Terms:

- **Installed skill**: a skill the `skills` CLI manages, listed in `skills-lock.json`. `npx skills update` overwrites it, and `install --frozen-lockfile` fails if its files differ from the lock's `computedHash`, so its files stay exactly as installed.
- **Adapted skill**: a skill copied from another author's repo into `.agents/skills/<name>/` and rewritten for Open Caddie. We own it. It is absent from `skills-lock.json`, and its `UPSTREAM.md` records where it came from.
- **Upstream**: the original skill in the author's repo.

To change a skill from a skills repo (mattpocock/skills, neondatabase/agent-skills), fork that repo and install from the fork, so it stays an installed skill. Adapt a skill when it lives in an app repo, or when the rewrite is too heavy to merge upstream.

## Adapting a skill

1. Copy the upstream files you draw on into `.agents/skills/<name>/`, and link `.claude/skills/<name>` to it like the other skills. Keep the upstream name unless it clashes with an installed skill or the adapted skill does a different job.
2. Rewrite them for this repo.
3. Add `UPSTREAM.md` from the [template](#upstreammd-template), with the synced-to commit set to the commit you copied from.

## Checking upstream

A Retro runs this for every `.agents/skills/*/UPSTREAM.md`. You can also run it any time.

1. Run the check command in `UPSTREAM.md`. It lists the upstream commits after the synced-to commit, then diffs the upstream skill directory. It uses a blobless sparse clone because the GitHub compare API returns at most 300 files, which truncates any busy repo.
2. Sort each change:
   - **Take**: port it, adapted to our version. If it collides with a divergence, update that divergence's why.
   - **Skip**: it touches a divergence or dropped item, or applies only to upstream's repo.
   - **Note**: undecided. Record it in the log and decide on a later check.
3. Set the synced-to commit to the upstream commit you reviewed, even when you take nothing, and add a dated log line listing what you took, skipped and noted.

## `UPSTREAM.md` template

````markdown
# Upstream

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
d=$(mktemp -d) && git clone -q --filter=blob:none --no-checkout --sparse https://github.com/<owner>/<repo>.git "$d" \
  && git -C "$d" log --format='%h %ad %s' --date=short <synced-to SHA>..HEAD -- <path/to/skill> \
  && git -C "$d" diff <synced-to SHA> HEAD -- <path/to/skill>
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
