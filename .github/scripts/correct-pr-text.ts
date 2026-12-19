import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
      firstTable(text) !== firstTable(before.body)
    ) {
      notes.push(
        `${notUpdated} the correction changed its first table, which the factory reads the ticket from.`,
      );
    } else {
      edit[field] = field === "title" ? text.trim() : text;
    }
  }
  return { edit, notes };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function readIfWritten(file: string): string | undefined {
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

function main() {
  const corrected = {
    title: readIfWritten(required("CORRECTED_TITLE")),
    body: readIfWritten(required("CORRECTED_BODY")),
  };
  if (!corrected.title && !corrected.body) {
    console.log("The review corrected neither the title nor the body.");
    return;
  }

  const pull = `repos/${required("GH_REPO")}/pulls/${required("PR_NUMBER")}`;
  const before: PrText = JSON.parse(readFileSync(required("BEFORE"), "utf8"));
  const live = JSON.parse(
    execFileSync("gh", ["api", pull], { encoding: "utf8" }),
  );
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
  appendFileSync(required("GITHUB_OUTPUT"), `note=${notes.join(" ")}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
