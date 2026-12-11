#!/usr/bin/env node
// Rejects source files too big for an agent to read in one go. The pre-commit
// hook passes staged files; with no arguments it checks every tracked one.
// Usage: node scripts/checks/check-file-tokens.mjs [file...]
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { relative, sep } from "node:path";

import {
  BYTES_PER_TOKEN,
  MAX_TOKENS,
  SOURCE_PATHSPECS,
  oversizedFiles,
} from "./file-tokens.mjs";

const args = process.argv.slice(2);
const files =
  args.length > 0
    ? args.map((file) => relative(process.cwd(), file).split(sep).join("/"))
    : execFileSync("git", ["ls-files", "-z", "--", ...SOURCE_PATHSPECS], {
        encoding: "utf8",
      })
        .split("\0")
        .filter(Boolean);

const oversized = oversizedFiles(
  files,
  // A tracked file deleted but not yet staged is still listed by git ls-files.
  (file) => statSync(file, { throwIfNoEntry: false })?.size ?? 0,
);

if (oversized.length === 0) process.exit(0);

console.error(
  `\nFiles over the ${MAX_TOKENS}-token limit (estimated as bytes / ${BYTES_PER_TOKEN}):\n`,
);
for (const { file, tokens } of oversized)
  console.error(`  ${file}  ~${tokens} tokens`);
console.error(`
Split each file before committing. Do not delete code, minify, strip comments,
or squash code onto fewer lines to get under the limit.

How to split:
- Split by responsibility, not by line count. Find the seams: groups of
  functions/components that change together and share little with the rest.
- Components: extract subcomponents (dialogs, list rows, form sections) into
  sibling files in the same _components/ folder. Move non-UI logic (state
  reducers, derived values, formatting) into a hook or a plain .ts file.
- Module code (src/modules/<name>/lib): split into sub-area files, e.g.
  reads.ts -> reads.ts + pairing-reads.ts. Keep the entry points (index.ts,
  server.ts) thin; re-export only what callers need. See src/modules/README.md.
- Long pipelines/workflows: move each step into its own file and keep the
  top-level file as the orchestrator that calls them in order.
- Tests: split by behaviour under test, one file per area, e.g.
  scorecard-import.parsing.integration.test.ts, scorecard-import.validation.integration.test.ts.
  Move shared fixtures/builders into a fixtures file in the same tests/ folder.
- Large data literals (prompts, seed data, fixtures, lookup tables): move them
  into their own files and import them.
- Types/constants/schemas that bloat a file: move them to a types.ts or
  schema.ts beside it.
- Do not just shuffle code into a "utils" or "helpers" dumping ground.

After splitting, update imports, then run: pnpm lint:boundaries && pnpm typecheck
`);
process.exit(1);
