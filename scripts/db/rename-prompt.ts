import { stripVTControlCharacters } from "node:util";

const DOWN = "\x1b[B";
const ENTER = "\r";

// drizzle-kit redraws the whole prompt on every key, so only the last render
// counts. Its options are listed with the cursor on the first, "create".
export function answerRenamePrompt(output: string): string[] {
  const plain = stripVTControlCharacters(output);
  const render = plain.slice(plain.lastIndexOf("created or renamed"));
  const options = render.split("\r\n").slice(1);
  const renames = options.filter((line) => line.endsWith("rename table"));
  if (!render.startsWith("created or renamed from another table")) {
    throw new Error(
      `db:generate:rename answers table-rename prompts only. Answer this one yourself with \`pnpm db:generate\`:\n${render}`,
    );
  }
  if (renames.length !== 1) {
    throw new Error(
      `db:generate:rename answers one table rename only: a table rename ships alone (EXPAND-CONTRACT.md, Tables):\n${render}`,
    );
  }
  return [...Array<string>(options.indexOf(renames[0])).fill(DOWN), ENTER];
}
