# What a Remote AFK run can't do

- **Edit `.github/`, `.husky/` or `lint-staged.config.mjs`.** Often only implied: a new automated check also runs in CI and the pre-commit hook, so adding one can mean editing both.
- **Use prod data.** It has the seed, plus a Bug Report's own prod snapshot.
- **Use the human's machine**: Orca, local databases, the wiki, or a bug that only shows up there.
- **Use `gh`, secrets or outside accounts.** The agent has no GitHub token, so it can't file issues, change labels or settings, or read an issue or PR its ticket doesn't name.
