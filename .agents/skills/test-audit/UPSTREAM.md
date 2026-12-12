# Upstream

Adapted skill: before editing it or syncing upstream, read [adapted-skills.md](../../../docs/agents/adapted-skills.md).

|                 |                                                               |
| --------------- | ------------------------------------------------------------- |
| Repo            | `openclaw/openclaw`                                           |
| Skill directory | `.agents/skills/test-audit`                                   |
| Adapted from    | `9b314581d3f43deb10691b881934dee04529d185` (2026-12-11)       |
| Synced to       | `9b314581d3f43deb10691b881934dee04529d185`                    |
| Author          | OpenClaw Foundation                                           |
| License         | MIT                                                           |

Drawn from: `SKILL.md`, `CAMPAIGN.md`, `references/audit.md`

## Check

```bash
R=openclaw/openclaw; D=.agents/skills/test-audit; S=9b314581d3f43deb10691b881934dee04529d185
since=$(gh api "repos/$R/commits/$S" --jq .commit.committer.date)
gh api "repos/$R/commits?path=$D&since=$since" --jq '.[] | .sha[:11] + " " + (.commit.message | split("\n")[0])'
H=$(gh api "repos/$R/commits/HEAD" --jq .sha)
for f in SKILL.md CAMPAIGN.md references/audit.md; do
  diff -u --label "$f@$S" --label "$f@$H" \
    <(gh api -H 'Accept: application/vnd.github.raw' "repos/$R/contents/$D/$f?ref=$S") \
    <(gh api -H 'Accept: application/vnd.github.raw' "repos/$R/contents/$D/$f?ref=$H")
done
gh api "repos/$R/contents/$D?ref=$H" --jq '.[] | .name'
echo "$H"
```

## Divergences

### `SKILL.md`

- Model-invoked on any test change → user-invoked (`disable-model-invocation: true`): the human evaluates the skill alone before any agent workflow picks it up (#426).
- Audit-then-report, with commits only under task authority → one run from baseline to a ready PR; the agent decides every mark and the human reviews the PR (#429, reversing #426's ledger-review issue).
- Authoring gate, junk patterns and retention bar rewritten for Open Caddie: junk patterns drawn from the players pilot audit in #426, retention bar names this app's high-value contracts.
- Seam rule → points to the `@internal` rule in `src/modules/README.md`, which `knip --production` in `pnpm check` already enforces (#470).
- Links to openclaw's testing docs, proof policy and autoreview → `src/test/README.md`, the AGENTS.md checks and `code-review`.

### `CAMPAIGN.md`

- Ledger marks R/F/C/D, the keeper pass and baseline failures as bugs → folded into the single audit run.
- Preservation review by independent reviewers plus one hand-made mutation per restored contract → `pnpm test:mutation <unit>` before and after, matched by `survivors.mjs`: no new Survived/NoCoverage mutant.
- Ledger shared between agents → local worksheet in `reports/test-audit/`; the PR body carries a summary.
- Mutant triage (kill/accept/follow-up) added as ledger Section 2: openclaw has no whole-file mutation run.

### `references/audit.md`

- Candidate evidence (owners, callers, history) → step 3, read for every test; history before any C or D.
- `deadcode:*` scans → `pnpm lint:deadcode`.

### Dropped

- Campaign mode, lanes, multi-agent discovery and the merge-main reconcile step → an audit unit is one module or shared area, small enough for one run.
- Openclaw-only junk patterns and retention items (prompt bytes, receipts, copied inventories, source greps, SDK/protocol/release contracts) → absent from this codebase.
- CI routing, `check-changed.mjs`, Vitest checkout warnings, land workflow → openclaw tooling.
- Product-defect repair with control runs → baseline failures are filed as bugs, not fixed in the audit.

## Sync log

- 2026-12-11 adapted from `9b314581d3f`.

## License

MIT License

Copyright (c) 2026 OpenClaw Foundation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
