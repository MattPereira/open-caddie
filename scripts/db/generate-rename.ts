import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

import { answerRenamePrompt } from "./rename-prompt";

// drizzle-kit asks whether a table was created or renamed, and fails without
// a terminal to answer on. util-linux `script` gives it one; this answers
// "rename" for the expand step of a table rename (EXPAND-CONTRACT.md, Tables).
const args = process.argv.slice(2);
if (args.some((arg) => !/^[\w=-]+$/.test(arg))) {
  throw new Error("Usage: pnpm db:generate:rename --name <migration_name>");
}

const child = spawn(
  "script",
  [
    "-qec",
    ["pnpm", "exec", "drizzle-kit", "generate", ...args].join(" "),
    "/dev/null",
  ],
  { stdio: ["pipe", "pipe", "inherit"] },
);

// The prompt arrives in chunks; answer once output has been quiet this long.
const PROMPT_SETTLE_MS = 300;
const KEY_GAP_MS = 200;

let unanswered = "";
let answering = false;
let answerTimer: NodeJS.Timeout | undefined;

const answer = async () => {
  let keys: string[];
  try {
    keys = answerRenamePrompt(unanswered);
  } catch (error) {
    child.kill();
    console.error(
      `\n${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
  answering = true;
  for (const key of keys) {
    // A key sent in the same write as the next one reads as one sequence.
    await sleep(KEY_GAP_MS);
    child.stdin.write(key);
  }
};

child.stdout.on("data", (chunk: Buffer) => {
  process.stdout.write(chunk);
  unanswered += chunk.toString();
  // Each key redraws the prompt, so wait for the choice to be confirmed.
  const resolved = unanswered.search(/will be (renamed|created)/);
  if (answering && resolved !== -1) {
    answering = false;
    unanswered = unanswered.slice(resolved);
  }
  clearTimeout(answerTimer);
  if (!answering && unanswered.includes("created or renamed")) {
    answerTimer = setTimeout(answer, PROMPT_SETTLE_MS);
  }
});

child.on("exit", (code) => process.exit(code ?? 1));
