import { describe, expect, it } from "vitest";

import { answerRenamePrompt } from "./rename-prompt";

const DOWN = "\x1b[B";
const ENTER = "\r";

// Captured from drizzle-kit 0.31, with the table names shortened.
const tableRename =
  "\r\nIs \u001b[1m\u001b[34mnew_table\u001b[39m\u001b[22m table created or renamed from another table?\r\n\u001b[32m❯ \u001b[39m\u001b[32m+\u001b[39m new_table                           \u001b[90mcreate table\u001b[39m\r\n  \u001b[33m~\u001b[39m old_table › new_table \u001b[90mrename table\u001b[39m";

describe("answerRenamePrompt", () => {
  it("picks the rename option of drizzle-kit's table prompt", () => {
    expect(answerRenamePrompt(tableRename)).toEqual([DOWN, ENTER]);
  });

  it("refuses a prompt with more than one table to rename from", () => {
    const twoCandidates = `${tableRename}\r\n  ~ other_table › new_table rename table`;

    expect(() => answerRenamePrompt(twoCandidates)).toThrow(/ships alone/);
  });

  it("refuses a column prompt", () => {
    const column =
      "\r\nIs status column in new_table table created or renamed from another column?\r\n❯ + status create column\r\n  ~ state › status rename column";

    expect(() => answerRenamePrompt(column)).toThrow(
      /table-rename prompts only/,
    );
  });
});
