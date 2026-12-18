---
status: accepted
date: 2026-12-14
---

# Remote Agent Runs are traced in Langfuse Cloud, with encrypted artifacts as a cold backup

Every Remote Agent Run sends its Claude Code sessions to Langfuse Cloud's free Hobby tier, so a human can see why a run did what it did and what it would have cost at API prices. Retros read a short timeline made from the encrypted Remote Agent Run artifacts first, and take cost from the traces. The budget is \$0: no paid tier of Langfuse or anything else. The decisions were made on the map [Wayfinder: choose and set up the factory's observability platform (tracing runs)](https://github.com/MattPereira/open-caddie/issues/517); each ticket linked below holds the detail.

- **Platform: Langfuse Cloud, Hobby tier** (US region). Picked to learn the tool hands-on, not after a bake-off. If Hobby can't hold the volume, the fallback is self-hosted Langfuse on the always-on Linux desktop, then a build of our own on `pull.ts`. See [Langfuse Cloud, self-hosted, or our own build?](https://github.com/MattPereira/open-caddie/issues/530) and [What does self-hosting Langfuse on the Linux desktop take?](https://github.com/MattPereira/open-caddie/issues/532).
- **Hook: Langfuse's Claude Code plugin, replayed after the agent step**, not Claude Code's OTel export, which sends no generations, so Langfuse could compute no cost. A step that runs from main after the agent step, with `if: always()`, feeds each transcript to the plugin's hook at a pinned SHA. The Langfuse key is never in the agent step's env, and CI's key is Application-scoped, so it can write traces but not read them. The agent can still reach the key: it runs on the same runner with `sudo`, so it can tamper with what the later step runs. The worst it can do is forge traces or spend Hobby units, accepted because uploading from a fresh runner would need the transcripts in an unencrypted artifact. The host and keys come from env, so moving to self-hosting only changes config. The step fails open and never fails a run. CI launches `claude` with `--thinking-display summarized`; without it, traces carry no reasoning. See [Which hooks get CI runs and Local Worker runs into Langfuse Cloud?](https://github.com/MattPereira/open-caddie/issues/531) and [Trace one Remote Agent Run into Langfuse Cloud](https://github.com/MattPereira/open-caddie/issues/533).
- **Tags**, on every trace of a run: `ci`, `workflow:`, `job:`, `run:<run-id>/<n>`, one `issue:` per issue the run serves (a Chain is found through its issue, so there is no `chain:` tag), `pr:`, `spec:`, `status:`. There is no trace seed, and no Langfuse link in `manifest.json`. See [#562, which tags tie a CI trace to its issue and Chain](https://github.com/MattPereira/open-caddie/issues/562).
- **Sessions**: every trace of a job shares the Langfuse session `run-<run-id>-<n>-<job>`. Every PR body a workflow opens and every review verdict starts with a provenance block (`provenance-block`): the issue it closes, the Lane with the run, and a Trace link to that session when the `LANGFUSE_PROJECT_ID` repo variable is set. See [Link each Remote Agent Run's Langfuse session from its PR body and verdict](https://github.com/MattPereira/open-caddie/issues/608).
- **Retros read timelines first, and Langfuse for cost**, through the Langfuse MCP with a read key kept only on the maintainer's machine. They read Langfuse first until 2026-12-18. The MCP returns each step's input and output whole or not at all, so reading 6 runs took about 91k tokens, where `pull.ts` timelines of the same runs take about 41k. GitHub Actions supplies the list of runs, so a run with no trace still shows up. Retro pages add tokens and API-equivalent cost per Chain. See [Does a Retro read Langfuse traces instead of Remote Agent Run artifacts?](https://github.com/MattPereira/open-caddie/issues/563).
- **Retention and data policy.** Runs are sent unfiltered and unmasked: the maintainer accepts that a secret or a prod player's data in a transcript reaches Langfuse Cloud in plaintext. Hobby shows only the last 30 days, so the encrypted artifacts stay, each kept 90 days, with no end date set for keeping them. `pull.ts` makes every Retro's timelines from them. A failed export is never resent, because CI starts each run with a fresh state dir.

Cost figures in Langfuse are list-price estimates, not spend: CI runs on the Claude subscription. A run is about 80 units, so CI uses about 8k of Hobby's 50k units a month.

## Considered options

- **Claude Code's OTel export to Langfuse's OTLP endpoint** was rejected: its traces are beta, carry no generations or cost, and redact content. Langfuse accepts traces only, not logs or metrics.
- **Running the plugin's live hook inside the agent step** was rejected because it would put a key that ingests traces in the agent's env.
- **Self-hosting from the start** was rejected for now. It is MIT-licensed and free of Hobby's caps, but it needs about 16 GiB of RAM, has no retention or backups unless we build them, and CI could reach it only over Tailscale or Funnel. It stays the fallback.
- **Dropping the artifacts** was rejected while Langfuse is being learned: they are the only copy of a run whose export failed, and of any run older than 30 days.

## Out of scope

Tracing Orca worker runs ([Include Orca worker runs in Retros, not just Remote Agent Runs](https://github.com/MattPereira/open-caddie/issues/516)) and evaluation scores and trends ([Learn Langfuse scoring and plan factory evaluation](https://github.com/MattPereira/open-caddie/issues/568)) are separate efforts.
