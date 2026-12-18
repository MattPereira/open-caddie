# Retro automation

An Orca automation on the human's machine starts a [Retro](../../.agents/skills/retro-remote-afk/SKILL.md#terms) once 6 or more Remote AFK runs are waiting, so no one has to remember to run one. It can't be a Remote AFK run: a Retro needs the private wiki in `~/Code/home`, the Langfuse read key and the age key, which live only on that machine ([KEY.md](../../.agents/skills/retro-remote-afk/KEY.md)).

## Setup

To rebuild it, on a machine where `orca repo list` shows `open-caddie`:

```bash
orca automations create \
  --name "open-caddie: Retro once 6 runs wait" \
  --trigger daily --time 09:00 \
  --precheck 'test "$(node .agents/skills/retro-remote-afk/runs.ts --count)" -ge 6' \
  --precheck-timeout 600 \
  --provider claude \
  --repo name:open-caddie --base-branch origin/main --setup skip \
  --prompt "/retro-remote-afk unattended"
```

- **Precheck**: runs in a shell in the repo's main checkout, before scheduled runs only, so it uses that checkout's `runs.ts` and the wiki as they stand: keep the checkout on `main`. A wiki behind its remote can start a Retro early; the Retro pulls it first, and stops if every run is retroed. It exits 0, so the run goes ahead, only when `runs.ts --count` prints 6 or more. `--count` counts runs, not issues, so 6 is a rough stand-in for the 3 issues a Retro takes: an implement and a review run each. If `runs.ts` fails, it prints no count, so the test fails and the run is skipped. Skips show in `orca automations runs --id <id>` as `skipped_precheck`.
- **Precheck timeout**: 600 seconds. The count makes GitHub API calls for each run no Retro covers, so it grows with the runs waiting: it took 2m10s with 27 runs waiting on 2026-12-17. Raise it if skips say `Precheck timed out`.
- **Run**: setup is skipped, since the Retro scripts need only Node. `unattended` tells the skill no one is there to settle Findings (step 4).

`orca automations show <id>` should match the command above. `orca automations run <id>` skips the precheck, so it starts a Retro whatever the count.
