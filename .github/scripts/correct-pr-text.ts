import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { required, runGh } from "./expand-contract-github.ts";

interface PrText {
  title: string;
  body: string;
}

interface Correction {
  edit: Partial<PrText>;
  notes: string[];
}

const normalized = (text: string) => text.replace(/\r\n/g, "\n").trim();

const firstTable = (body: string) =>
  normalized(body).match(/^\|.*(\n\|.*)*/m)?.[0];

const ticket = (body: string) =>
  body.match(/(?:closes|fixes|resolves) #(\d+)/i)?.[1];

export function planCorrection(
  before: PrText,
  now: PrText,
  corrected: Partial<PrText>,
): Correction {
  const edit: Partial<PrText> = {};
  const notes: string[] = [];
  for (const field of ["title", "body"] as const) {
    const text = corrected[field];
    if (!text?.trim() || normalized(text) === normalized(before[field]))
      continue;

    const notUpdated = `A fix made the PR's ${field} false, but the ${field} was **not updated**:`;
    if (now[field] !== before[field]) {
      notes.push(`${notUpdated} someone edited it during this run.`);
    } else if (
      field === "body" &&
      (firstTable(text) !== firstTable(before.body) ||
        ticket(text) !== ticket(before.body))
    ) {
      notes.push(
        `${notUpdated} the correction changed its first table or the ticket it closes.`,
      );
    } else {
      edit[field] = field === "title" ? text.trim() : text;
    }
  }
  return { edit, notes };
}

function readIfWritten(file: string): string | undefined {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

function main() {
  const env = process.env;
  const corrected = {
    title: readIfWritten(required(env.CORRECTED_TITLE, "CORRECTED_TITLE")),
    body: readIfWritten(required(env.CORRECTED_BODY, "CORRECTED_BODY")),
  };
  if (!corrected.title && !corrected.body) {
    console.log("The review corrected neither the title nor the body.");
    return;
  }

  const pull = `repos/${required(env.GH_REPO, "GH_REPO")}/pulls/${required(env.PR_NUMBER, "PR_NUMBER")}`;
  const before: PrText = JSON.parse(
    readFileSync(required(env.PR_TEXT_BEFORE, "PR_TEXT_BEFORE"), "utf8"),
  );
  const live = JSON.parse(runGh("api", pull));
  const { edit, notes } = planCorrection(
    before,
    { title: live.title, body: live.body ?? "" },
    corrected,
  );

  if (Object.keys(edit).length > 0) {
    execFileSync(
      "gh",
      ["api", "--method", "PATCH", pull, "--input", "-", "--silent"],
      { input: JSON.stringify(edit) },
    );
  }
  console.log(`Corrected: ${Object.keys(edit).join(", ") || "nothing"}.`);
  for (const note of notes) console.log(`::warning::${note}`);
  appendFileSync(
    required(env.GITHUB_OUTPUT, "GITHUB_OUTPUT"),
    `note=${notes.join(" ")}\n`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
