---
name: local-dev
description: Running the app on the human's machine. Use when starting the dev server, pointing it at the seed or a copy of prod, signing the human in, or setting up the local databases.
---

# Local dev

The app runs on a local Postgres, never on Neon. Two databases, one per dev server command:

| Database           | Holds              | Server                  | Sign-in link                    |
| ------------------ | ------------------ | ----------------------- | ------------------------------- |
| the seed (below)   | the seed (default) | `pnpm dev:agent`        | `pnpm -s db:sign-in <who>`      |
| `open_caddie_prod` | a copy of prod     | `pnpm dev:agent --prod` | `pnpm -s db:sign-in:prod <who>` |

The seed is `open_caddie` in the main checkout. A linked worktree (an Orca workspace) has a seed of its own, `oc_dev_<hash of its path>`, so one branch's migrations or `db:reset` can't break another's. `pnpm dev:agent` creates, migrates and seeds it on first start, and migrates it on every start after. The `db:*` commands use it too. The prod copy is shared by every checkout on purpose.

`pnpm dev` and `pnpm dev:prod` are the human's. In a linked worktree, `pnpm dev` still reads `open_caddie`.

## Steps

1. **Pick one row.** "Prod", "real data" or "prod db" means the copy. Everything else means the seed. Every later step uses that row's commands.
2. **Fill its database**, using the one case below that matches:
   - Seed, linked worktree: `pnpm dev:agent` fills it, so skip this step. `pnpm db:reset` starts it over, and is the fix when `dev:agent` says the migrations don't match (a rebase rewrote them).
   - Seed, main checkout: `pnpm db:reset` when it's empty, or when pages fail on a missing column or table (another branch migrated it).
   - Copy: skip this step. The server and sign-in commands stop and name the fix when the copy's migrations don't match this branch's. `pnpm db:copy-prod` also fetches newer data, and replaces the copy for every checkout.
3. **Start the server** with the row's command, in the foreground, and read the address it prints. It returns once the server is ready, so it needs no `nohup` or `&`; run it again to get the address back. It runs in a memory-capped scope on a port of its own per worktree, and stops itself after 10 idle minutes. Its log is `.dev-agent/server.log`. Each route compiles cold on its first visit after a start, because the dev cache is off on disk: a stale one made pages reload in a loop (#723). Switching between seed and copy means `pnpm dev:agent stop` first. `Another next dev server is already running` is the human's `pnpm dev`: ask them about it.
4. **Sign in.** Mint the link with the row's command. It picks up the address of the running `dev:agent` server:

   ```bash
   pnpm -s db:sign-in admin
   ```

   `admin` is a Platform Admin; any other argument is an email. Each link works once, and its token lands in the row's database, so the command must match the server. Give the human the link to open; to drive the page yourself, see `docs/agents/agent-browser.md`.

5. **Stop the server** with `pnpm dev:agent stop` when you're done checking, unless the human is still using it.

Done when the server answers at its address and the human has a fresh link minted for that address.

## Cleanup

Orca's archive hook (`orca.yaml`) drops a worktree's seed and E2E database (`oc_e2e_<hash of its path>`) when Orca deletes the worktree. `pnpm db:prune` drops the rest: those whose worktree is gone, and test databases whose run was killed. Orca's setup hook runs it for every new worktree. It drops only databases named `oc_*`, and none with a connection. It judges staleness by the `COMMENT ON DATABASE` stamped on each database the tooling creates, naming what keeps it alive: a worktree's checkout path, or the process that created it.

## Setup, once per machine

A missing `DATABASE_URL` or database means setup. See [SETUP.md](SETUP.md).
