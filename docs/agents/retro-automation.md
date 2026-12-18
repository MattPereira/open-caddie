# Retro automation

An Orca automation on the human's machine checks every hour whether to start a [Retro](../../.agents/skills/retro-remote-afk/SKILL.md#terms), so the next one starts soon after the human settles the last one's Findings. It can't be a Remote AFK run: a Retro needs the private wiki in `~/Code/home`, the Langfuse read key and the age key, which live only on that machine ([KEY.md](../../.agents/skills/retro-remote-afk/KEY.md)).

## Setup

To rebuild it, on a machine where `orca repo list` shows `open-caddie`:

```bash
orca automations create \
  --name "open-caddie: Retro once Findings are settled" \
  --trigger hourly \
  --precheck 'node .agents/skills/retro-remote-afk/gate.ts check' \
  --precheck-timeout 600 \
  --provider claude \
  --repo name:open-caddie --base-branch origin/main --setup skip \
  --prompt "/retro-remote-afk unattended"
```

Setup is skipped, since the Retro scripts need only Node. `unattended` tells the skill no one is there to settle Findings (step 4).

`orca automations show <id>` should match the command above. `orca automations run <id>` skips the check, so it starts a Retro whatever the state.

## The check

`gate.ts check` prints one line saying why a Retro should start or not, and exits 0 only to start one. It stops at the first test that says skip, cheapest first:

1. **Lock**: a Retro is running.
2. **Undecided Finding**: an open issue has both `retro-finding` and `needs-triage`. Settling it swaps `needs-triage` for a `ready-*` label, or closes it.
3. **Too few runs**: fewer than 6 wait. That counts runs, not issues, so 6 is a rough stand-in for the 3 issues a Retro takes: an implement and a review run each.

A failed `gh` call or count exits 2 with the error, so no Retro starts. Orca lists a skip and a failure alike as `skipped_precheck` in `orca automations runs --id <id>`: run the check by hand to see which it was.

It runs in the repo's main checkout, with that checkout's scripts and the wiki as they stand: keep the checkout on `main` and pulled. A wiki behind its remote can start a Retro early; the Retro pulls it first, and stops if every run is retroed.

The count makes GitHub API calls for each run no Retro covers, so it grows with the runs waiting: it took 2m10s with 27 waiting on 2026-12-17. Raise the 600-second timeout if skips say `Precheck timed out`.

## The lock

Every Retro, attended or not, holds `retro-remote-afk.lock` in the shared git directory, which every worktree sees and git never commits. The check ignores a lock 3 hours old or more, so a crashed Retro can't block for longer, but a Retro that runs longer loses its protection.

To clear it by hand, first make sure no Retro is running, then run `node .agents/skills/retro-remote-afk/gate.ts unlock` in any worktree.
