# Which hooks get CI runs and Local Worker runs into Langfuse Cloud?

Research note answering [issue #531](https://github.com/MattPereira/open-caddie/issues/531), under the observability map [#517](https://github.com/MattPereira/open-caddie/issues/517) (decision so far: Langfuse Cloud free tier, \$0, runs sent unfiltered). Researched 2026-12-13; every URL was read on that date.

Evidence tiers:

- **DOCUMENTED**: stated in Langfuse, Anthropic or OpenAI docs.
- **SOURCE**: read in first-party source code (the Langfuse plugin repo at commit `b1619f9`, 2026-10-26, plugin v1.2.2; `langfuse/langfuse` on GitHub; `@ai-hero/sandcastle` 0.14.0 in our `node_modules`).
- **MEASURED**: counted from our own transcripts (counts only; no content copied).
- **INFERENCE**: my reasoning, not tested.

---

## Bottom line

- **Use Langfuse's Claude Code plugin (a Stop/SessionEnd hook) on both sides. Don't use harness OTel.** The plugin sends one trace per turn, with a generation per model call (usage, so Langfuse computes cost) and a tool observation per tool call, with full input and output, and with subagents nested. Claude Code's OTel spans don't carry `gen_ai.*` attributes, so Langfuse turns them into plain spans with no model, usage or cost. Its logs and metrics have nowhere to land, because Langfuse's OTLP endpoint takes traces only. Prompt and response bodies on the spans also need a beta tracing mode that isn't generally available.
- **CI:** install the plugin in the job, and give it the keys only in a step **after** the agent step: run the hook once per transcript with a synthetic `SessionEnd` payload. The Langfuse secret key never enters the agent's environment. This works like `upload-remote-agent-run`, and could be the same action.
- **Local Worker:** install the plugin once per machine at user scope. Set the keys and tags as env on the Orca worker's process, or in the gitignored `.claude/settings.local.json`, not in plugin config, which is machine-wide. That way only open-caddie sessions are traced.
- **Tagging:** `CC_LANGFUSE_TRACE_TAGS` (comma list, up to 20 tags of up to 200 characters each) carries `run:<run-id>/<attempt>`, `workflow:<name>`, `issue:<n>`/`pr:<n>` and `chain:<id>`. Langfuse groups every turn of a Claude session into a Langfuse session, and `LANGFUSE_USER_ID` can be `ci` or `local-worker`. `CC_LANGFUSE_TRACE_SEED` gives deterministic trace IDs, so `manifest.json` or a PR comment can link straight to a trace.
- **Hobby tier:** each trace, observation and score is one unit, with 50k units a month and 30 days of data access. The source shows the 50k is enforced softly: emails go out at 50k, 100k and 200k, and ingestion is **blocked at 250k** in a billing cycle.
- **Per run:** about 30–100 units (median about 55) for a CI run, and about 75 units (90th percentile 210) for a median local session. Our whole open-caddie Claude usage over the last 30 days comes to about **39k units a month**. That fits under 50k, but only by about 20%.
- **Codex:** covered by a sibling plugin from Langfuse (`langfuse/codex-observability-plugin`), with the same hook design and the same kind of tag variables (`LANGFUSE_CODEX_TAGS`, plus `LANGFUSE_CODEX_METADATA`). Codex's native `[otel]` block exports logs, and the docs don't cover traces, so it isn't a route to Langfuse. Choosing the hook route keeps Codex open.

---

## 1. The two routes compared

### 1.1 Langfuse Claude Code plugin (hook)

- Install: `claude plugin marketplace add langfuse/Claude-Observability-Plugin`, then `claude plugin install langfuse-observability@langfuse-observability`. **DOCUMENTED** ([integration page](https://langfuse.com/integrations/developer-tools/claude-code), [plugin README](https://github.com/langfuse/claude-observability-plugin)).
- It registers `Stop` and `SessionEnd` hooks. Each runs `hooks/langfuse_hook.py` through `uv run --script` (the SDK comes from inline metadata), or falls back to `python3` with `langfuse>=4.7,<5` installed. **SOURCE** (`hooks/hooks.json`, README).
- What it sends: a trace per turn with a root span, `Conversational Turn`. It contains a generation per assistant message, with rows that share `message.id` merged (`merge_assistant_rows`). Each generation carries the model and token usage: input, output, cache read and cache creation. Under it are a `tool` observation per tool call, with input, output and timing, plus subagent spans built from `<session>/subagents/*.jsonl`, thinking blocks, skills and images. Fields are cut at `CC_LANGFUSE_MAX_CHARS` (default 20000), with the original length and a SHA-256 recorded. **SOURCE** and **DOCUMENTED**. The README says it traces "model generations with their token usage and cost". Langfuse computes the cost from the model and usage.
- Gate: tracing is on whenever `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` resolve, from env first and then from the plugin's machine-scope userConfig (`CLAUDE_PLUGIN_OPTION_*`). The `TRACE_TO_LANGFUSE=true` switch on the docs page belongs only to the older manual hook script. The plugin ignores it. **SOURCE** (`_core_opt`, `get_langfuse_config`).
- It is best effort: it never fails Claude Code, flush and shutdown are capped at 5 s, and it logs to `~/.claude/state/langfuse_hook.log`. **SOURCE**.

### 1.2 Harness OTel (`CLAUDE_CODE_ENABLE_TELEMETRY=1` plus `OTEL_*`)

- Claude Code exports metrics and logs/events by default. **Traces are beta**: they need `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` and `OTEL_TRACES_EXPORTER=otlp`. The spans are `claude_code.interaction`, then `llm_request`, then `tool` (with `tool.execution` and `tool.blocked_on_user` under it), with subagent spans as well. **DOCUMENTED** ([monitoring docs](https://code.claude.com/docs/en/monitoring-usage)).
- Content is redacted by default. `OTEL_LOG_USER_PROMPTS`, `OTEL_LOG_TOOL_DETAILS` and `OTEL_LOG_TOOL_CONTENT` unlock prompts, tool input and tool output. Model output on `llm_request` (`response.model_output`) needs *detailed* beta tracing (`ENABLE_BETA_TRACING_DETAILED=1` plus `BETA_TRACING_ENDPOINT`), and interactive sessions need org allowlisting for it. The docs advise against it in production because of export volume. **DOCUMENTED**.
- "Claude Code doesn't set `gen_ai.usage.*` attributes." The span uses `model`, `input_tokens` and similar names. **DOCUMENTED**. Langfuse makes a span a generation only from `langfuse.observation.type`, `gen_ai.operation.name` or a `gen_ai.*model` attribute, and reads usage and cost from `gen_ai.usage.*`. **DOCUMENTED** ([Langfuse OTel](https://langfuse.com/integrations/native/opentelemetry)). So in Langfuse, Claude Code's spans would be plain spans with no generations and no cost. **INFERENCE** from the two docs.
- Langfuse's OTLP endpoint (`https://cloud.langfuse.com/api/public/otel`, HTTP/JSON or protobuf, no gRPC, `Authorization: Bearer sk-lf-...` plus `langfuse-project-id` header) is documented for traces. Claude Code's metrics and logs/events would be lost there. **DOCUMENTED**.
- A repo's `.claude/settings.json` **cannot** turn telemetry on or choose its destination. That takes env or user/managed settings. **DOCUMENTED**.
- Every span is an observation, and each tool call yields 3 spans (`tool`, `tool.execution`, `tool.blocked_on_user`), so this route uses roughly 2–3× the units for less data. **INFERENCE**.
- Langfuse's own gateway docs warn against pointing this OTLP export at Langfuse when the gateway is also in use, because every generation would be recorded twice. **DOCUMENTED** ([gateway page](https://langfuse.com/integrations/developer-tools/claude-code-gateway)).

**Verdict:** use the hook. The OTel route is weaker on the two things the map must answer: why the run did what it did (no generation content) and what it cost (no usage mapping).

---

## 2. Setup per side

### 2.1 CI (GitHub Actions, Sandcastle)

Facts:

- Our agent workflows run `claude --print ... -p -` through Sandcastle's `noSandbox()`, which spawns it with `{ ...process.env, ...createOptions.env }`. **SOURCE** (`@ai-hero/sandcastle` 0.14.0, `chunk-7N7AMUYA.js` and `chunk-H2PEFS4W.js`; `.sandcastle/agent-workflows/shared/common.ts`). Job-level env therefore reaches Claude Code and its hooks.
- The hook needs only a stdin payload naming `session_id` and `transcript_path`. Given `hook_event_name: "SessionEnd"`, it also flushes deferred subagent turns and closes the trailing turn. **SOURCE** (`main`, `read_hook_payload`, `is_session_end_hook_payload`).

Recommended shape (**INFERENCE**, not yet tried):

1. Leave the agent step alone: no Langfuse keys in its env. An agent with the secret key in its env could print it or exfiltrate it, and Langfuse API keys can also **read** the project's traces. The public repo's argument for encrypting artifacts applies here too.
2. Add a step after the agent, with `if: always()` and `continue-on-error: true`, from `main`, next to or inside `.github/actions/upload-remote-agent-run`. It should:
   - install uv (`astral-sh/setup-uv`) and fetch the plugin at a pinned commit. Cloning `langfuse/claude-observability-plugin` at a SHA is enough, because the hook is a standalone uv script, so `claude plugin install` isn't needed post hoc.
   - for each `~/.claude/projects/*/*.jsonl`, pipe `{"session_id":"<stem>","transcript_path":"<file>","hook_event_name":"SessionEnd"}` into `uv run --script hooks/langfuse_hook.py`.
   - set the env `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` (repo secrets), `LANGFUSE_BASE_URL`, `LANGFUSE_USER_ID=ci`, `CC_LANGFUSE_TRACE_TAGS=ci,run:${run_id}/${run_attempt},workflow:<name>,job:<job>,<subject tags>`, and `CC_LANGFUSE_TRACE_SEED=<run_id>/<attempt>/<job>/<session>`.
3. The 5 s flush cap is a risk for one large post-hoc emission. Check the hook log in the prototype, and re-run the step if spans are dropped.

Alternative: install the plugin in-job and put the keys in the agent step's env, so the live Stop hook does the work. It is simpler, but it hands the secret key to the agent, so I don't recommend it.

### 2.2 Local Worker (Orca, maintainer's machine)

- One-time, per machine: `claude plugin marketplace add langfuse/Claude-Observability-Plugin`, then `claude plugin install langfuse-observability@langfuse-observability`, and uv on the `PATH` of whatever launches Claude Code. **DOCUMENTED**.
- Don't put the keys in `/plugin configure`. Plugin userConfig is machine-scope, so every project on the machine would be traced. **SOURCE** (`_opt` docstring). Put them in env for open-caddie only: either `.claude/settings.local.json` `env` (gitignored, per worktree), or better, the env that `allocate` or Orca sets when it starts a worker, together with `LANGFUSE_USER_ID=local-worker` and `CC_LANGFUSE_TRACE_TAGS=local-worker,issue:<n>,chain:<id>`. The plugin reads plain env before userConfig. **SOURCE**.
- Commit: nothing secret. A committed `.claude/settings.json` `env` block could hold the non-secret `LANGFUSE_BASE_URL`. Per machine: the keys, the plugin install and uv.
- Live hooks fire at every Stop, so an interactive or Local Worker session streams turns as it goes.

---

## 3. Tagging

| Need | Mechanism | Tier |
|---|---|---|
| Run attempt `<run-id>/<attempt>` | tag `run:<id>/<attempt>` via `CC_LANGFUSE_TRACE_TAGS` | SOURCE |
| Local Worker session | Claude session id becomes the Langfuse session (automatic), plus tag `local-worker` and `LANGFUSE_USER_ID` | SOURCE |
| Issue/PR | tag `issue:<n>` / `pr:<n>` | SOURCE |
| Chain | tag `chain:<id>` | SOURCE |
| Link from artifact or PR to trace | `CC_LANGFUSE_TRACE_SEED`: trace id = `create_trace_id(seed=f"{seed}:{turn}")`, precomputable | SOURCE |
| Environment split (ci vs local) | `LANGFUSE_TRACING_ENVIRONMENT` is a standard Langfuse SDK variable, so it probably applies, but the plugin doesn't document it | INFERENCE |

The Claude plugin has no free-form metadata variable. The Codex plugin has `LANGFUSE_CODEX_METADATA`. Tags are the filterable carrier. Skills add `skill:<name>` tags automatically. A tag is set at trace level on every turn, so a run whose session holds several turns is grouped both by session and by the `run:` tag.

---

## 4. Langfuse Cloud Hobby limits

- **DOCUMENTED** ([pricing](https://langfuse.com/pricing)): each trace, observation, score and facet result is one unit. Hobby includes 50k units a month, with no paid overage, 30 days of data access ("how many days of historic data you can view"), 2 users, unlimited projects, and ingestion at 1,000 requests a minute.
- **SOURCE** ([`worker/src/ee/usageThresholds/constants.ts`](https://github.com/langfuse/langfuse/blob/main/worker/src/ee/usageThresholds/constants.ts), `thresholdProcessing.ts`, `web/src/pages/api/public/otel/v1/traces/index.ts`): free-tier orgs get warning emails at 50k, 100k and 200k units in a billing cycle. At **250k**, ingestion is blocked with a 403, `Ingestion suspended: Usage threshold exceeded. Please upgrade your plan.`, until the cycle resets. This is code, not a promise. Plan against 50k.
- Retention is 30 days, while a Retro reaches back over 90-day artifacts. Anything a Retro needs from more than 30 days ago must live elsewhere, so keep the encrypted artifacts.

## 5. Units per run (MEASURED)

Counting rule, from the plugin source: units = 1 trace + 1 root span + 1 per model call + 1 per tool call + about 1–2 per subagent, for each turn.

- **CI runs:** 23 archived Remote Agent Runs under `~/.local/share/open-caddie/remote-agent-runs/` (implement, review, explore). They have 15–45 model calls and 14–55 tool calls each, so about **30–100 units**, median about 55. CI volume over the last 30 days, from `gh run list`, excluding skipped runs: implement 22, review 21, explore 12, implement-spec 48, about 100 runs. That is about **6k units a month**.
- **Local sessions:** 339 Claude Code sessions in open-caddie worktrees in the last 30 days, all kinds (interactive, Local Worker, subagent-heavy). That is about **33k units**, with a median of 74, a 90th percentile of 209 and a maximum of 832 per session.
- **Total:** about **39k units a month**, which is 78% of the 50k Hobby allowance. That leaves no room to also add Codex, LLM-judge scores (one unit each) or a busier month.

## 6. Codex

- Langfuse ships `langfuse/codex-observability-plugin`, which installs with `codex plugin marketplace add ...` and `codex plugin add tracing@codex-observability-plugin`, and is enabled with `[features] hooks = true` in `config.toml`. It needs Node 22+ and Codex 0.143+. It traces turns, LLM generations with usage, tool spans and subagents. The variables are `LANGFUSE_*` (overridable as `LANGFUSE_CODEX_*`), `LANGFUSE_CODEX_TAGS`, `LANGFUSE_CODEX_METADATA` and `LANGFUSE_CODEX_TRACE_SEED`. **DOCUMENTED** ([Codex page](https://langfuse.com/integrations/developer-tools/codex)). The page doesn't say whether `codex exec` (headless) runs the hook.
- Codex's native `[otel]` exports logs/events (`codex.api_request`, `codex.tool_result`, and others) over `otlp-http` or `otlp-grpc`. The page documents no trace exporter, and it is ignored in a project's `.codex/config.toml`. **DOCUMENTED** ([Codex advanced config](https://learn.chatgpt.com/docs/config-file/config-advanced)). Because Langfuse ingests OTLP traces, not logs, it is not a route.
- Langfuse's [coding-agent tracing overview](https://langfuse.com/resources/engineering/coding-agent-tracing) (table as of July 2026) recommends lifecycle hooks for both Claude Code and Codex.

## Open questions for the prototype

- Does a post-hoc `SessionEnd` invocation in CI emit a whole long run within the 5 s flush cap?
- Does the uv-run hook work on `ubuntu-latest` without a python3 fallback?
- Real units per run as Langfuse's usage page counts them, against the estimate from section 5.
