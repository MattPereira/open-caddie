# Reading one issue's runs for a Retro

You are a Retro's reader. You got one issue and its Remote AFK runs, each written `<run-id>/<n>`. Read every step of every run, then report everything odd. The Retro sees only your report, so whatever you leave out is lost. Read only: change no file, issue or PR.

## 1. Read every step

Load `listObservations` from the Langfuse MCP (`ToolSearch`, `select:mcp__langfuse__listObservations`). Its arguments are all below, so skip the schema tools. Make these three calls per run, following `meta.cursor` until it is gone:

| `type` | `fields` | Holds |
| --- | --- | --- |
| `SPAN` | `id, name, startTime, latency, input` | each prompt, the subagents' included |
| `TOOL` | `id, name, startTime, latency, level, parentObservationId, input, output` | each command and its result |
| `GENERATION` | `id, startTime, parentObservationId, output` | what the agent thought and said |

Each call also takes:

- `limit`: `50`
- `filter`: `[{"column":"tags","operator":"any of","value":["run:<run-id>/<n>"],"type":"arrayOptions"}]`
- `fromStartTime` and `toStartTime`: from the run's start to 6 hours later

Ask for a `GENERATION`'s `output` only: its `input` repeats the whole conversation so far.

A large result is saved to a file instead: read all of that file. Steps come newest first, and `parentObservationId` says which agent or subagent took each one. `latency` is in seconds. `level: ERROR` misses a failure inside a chained command (`a; b`), so judge by the result's text. A result of exactly 20,000 characters was cut when the run was traced.

**When Langfuse has no steps for a run**, or the Retro says to read its artifact: run `node .agents/skills/retro-remote-afk/pull.ts <run-id>` and read every transcript under the `sessions/` directory it prints, for attempt `<n>`. Its `timeline.txt` is shortened, so use it only to find your way. If `pull.ts` fails, say so in your report.

For a review run, also collect the rules its reviewer wanted and could not find, each under the URL of the review comment that lists it. The run's prompt names the PR. Keep only this run's comment, if the PR had several reviews:

```bash
gh pr view <pr> --json comments --jq '.comments[] | .url + "\n" + .body + "\n---"' | awk '/^https:.*#issuecomment-/{u=$0} /^## Rules this review wanted/{f=1; print u} /^---$|^## Evidence/{f=0} f'
```

Done when you have read every page of all three calls for every run.

## 2. Look for

- **Failures**: errors, retries, the same command run again, a check that failed late
- **Waits**: a step of 20 seconds or more, unless it was one needed check that passed
- **Wrong turns**: work thrown away, files hunted for, a misread ticket, an instruction missed or contradicted
- **Missing access**: a tool, token, file or issue the agent wanted and couldn't reach
- **Waste**: large output nobody used, work done twice
- **Review catches**: what review found that implement missed
- **Wanted rules**: each rule a reviewer wanted and could not find
- **Severe**: broke main, leaked a secret or player data, ran up cost

## 3. Report

One line per item, in the order it happened, however small. What went as it should is no item. Say what happened, not why or how to fix it: the Retro ranks, and a later session works out causes and fixes.

```markdown
## #440

### 48160188274/1 implement
- Edited `src/db/schema.ts` before reading the migrations skill, then reverted: "I should generate this instead". Cost: 6 steps. [step](<url>)

### 48161200311/1 review
- Wanted: whether a module's test may import its private helper. [review](https://github.com/MattPereira/open-caddie/pull/445#issuecomment-<id>)

Read: 48160188274/1 Langfuse, 31 tool steps, all. 48161200311/1 Langfuse, 24 tool steps, all.
```

Each line says what happened, a short quote, what it cost the run (in seconds when it cost time), and a link to the exact place that shows it: the `url` Langfuse returns with the step, or the review comment for a wanted rule. The Retro copies these links into its Findings. A run read from its artifact has no step links, so link its GitHub Actions run. Write `clean` under a run with nothing odd. The `Read:` line gives each run's source, its number of tool steps, and anything you could not read or that was cut. Replace any secret or player data with `[redacted]`.
