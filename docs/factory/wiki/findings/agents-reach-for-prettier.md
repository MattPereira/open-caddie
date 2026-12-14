---
status: fixed
issue: 450
first-seen: 2026-12-09
last-seen: 2026-12-09
runs:
  - 48158091987/1
  - 48444367617/1
  - 48444478019/1
  - 48445240881/1
---

# Agents run prettier, but the repo formats with oxfmt

## What goes wrong

After editing files, implement and review agents run `prettier` (directly or via `pnpm exec`). It isn't installed, the command fails, and the agent then greps `package.json` or `lint-staged.config.mjs` to discover the formatter is `oxfmt` (`pnpm format`). It costs one to three tool calls per run and an `ERROR` line in the timeline. No run shipped unformatted code: lint-staged formats on commit anyway.

## Evidence

- [48158091987/1](https://github.com/MattPereira/open-caddie/actions/runs/48158091987/attempts/1), implement of #436: `pnpm exec prettier --write` failed with "Command prettier not found", then grepped `package.json` for a format script.
- [48444367617/1](https://github.com/MattPereira/open-caddie/actions/runs/48444367617/attempts/1), implement of #346: chained prettier after an edit script; "prettier: not found", then read `package.json` and `lint-staged.config.mjs`.
- [48444478019/1](https://github.com/MattPereira/open-caddie/actions/runs/48444478019/attempts/1), implement of #152: same failure, then "Checking which formatter the repo uses" and switched to `npx oxfmt`.
- [48445240881/1](https://github.com/MattPereira/open-caddie/actions/runs/48445240881/attempts/1), review of PR #448: same failure (exit 127), then grepped `package.json` and `.husky/pre-commit`.

## Suspected cause

`AGENTS.md` names oxlint for linting but never names the formatter, so agents default to prettier from training.

## Fix

Fixed by #451 (merged 2026-12-11): `AGENTS.md` now names `pnpm format` and oxfmt. None of the 6 runs in the [2026-12-14 Retro](../retros/2026-12-14.md) called prettier.

Name the formatter where agents already look: one line in `AGENTS.md` next to the `pnpm lint` line, e.g. "`pnpm format` formats with oxfmt; there is no prettier."
