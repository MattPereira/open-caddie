## Agent skills

### Issue tracker

Issues use GitHub; external PRs are not a triage surface. See [issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

Canonical triage labels use their default names. See [triage-labels.md](docs/agents/triage-labels.md).

### Project board

Before reading or moving a card on the Kanban board, or when Lane or Queue order comes up: [project-board.md](docs/agents/project-board.md).

### Chief of Staff

In a `/chief-of-staff` session, or when the human asks what to work on next: [chief-of-staff.md](docs/agents/chief-of-staff.md).

In a human-led session, when the human says the work is ready, and after each later round of changes, tell the Chief of Staff. This is the sanctioned channel, not a way around a blocked SendMessage tool:

```bash
pnpm chief:tell --subject 'Done: <ticket or PR>' --body '<link, what changed, what the human decided that differs from the issue, and what is left>'
```

In an Orca terminal (`$ORCA_CLI_COMMAND` is set), when the environment costs you a retry or a workaround (a failed command, a stale database, a tool that didn't work), tell the Chief of Staff the same way, once per problem, then carry on without waiting for a reply:

```bash
pnpm chief:tell --subject 'Trouble: <what failed>' --body '<ticket or PR, the error, and what you did instead>'
```

### Credentials

When a workflow fails on auth, or you add, replace or need the expiry date of a secret: [credentials.md](docs/agents/credentials.md).

### Domain docs

Single-context layout. See [domain.md](docs/agents/domain.md).

### AI vocabulary

When you write about agents or how they work, in docs, skills, issues or PRs, use our docs' terms where they define one, and otherwise the [Dictionary of AI Coding](https://github.com/mattpocock/dictionary-of-ai-coding/tree/main/dictionary)'s.

### Coding standards

Follow [CODING_STANDARDS.md](./CODING_STANDARDS.md).

### Modules

Domain code is moving into deep modules: see [src/modules/README.md](./src/modules/README.md) before adding or importing one. `pnpm lint:boundaries`, `pnpm check:module-tests` and `pnpm check:export-collisions` enforce it.

### Components

Before you add, move or share a component, or when `pnpm lint:boundaries` rejects a component import: [src/components/README.md](./src/components/README.md).

### Integration tests

Integration test files share modules, so they must not mock one themselves: see [src/test/README.md](./src/test/README.md) before writing one.

## Automated checks

Do these checks in this order before you report a change to `src/` as complete:

1. `pnpm typecheck`
2. `pnpm lint:boundaries`, `pnpm check:module-tests` and `pnpm check:export-collisions`
3. `pnpm test`
4. `pnpm test:mutation`

Or run the first three steps with `pnpm check`.

`pnpm lint` lints the whole repository with oxlint (`.oxlintrc.json`). `pnpm lint:deadcode` runs knip (`knip.jsonc`), which fails on unused files, exports and dependencies; `pnpm check` runs both.

`pnpm check:doc-links` lists broken relative links and heading anchors in the docs, skills and READMEs; `pnpm check` runs it.

`pnpm format` formats the whole repository with oxfmt (`.oxfmtrc.json`).

### About agent-browser

Drive the app in a real browser to check a change tests can't see, or to answer a question about a page yourself rather than asking: [agent-browser.md](docs/agents/agent-browser.md).

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.
