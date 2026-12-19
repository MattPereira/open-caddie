import { describe, expect, it } from "vitest";
import { planCorrection } from "./correct-pr-text";

const table = [
  "| Issue | Author |",
  "| --- | --- |",
  "| Closes #521 | [Remote AFK](https://example.com/runs/1) |",
].join("\n");
const body = `${table}\n\n---\n\n## Summary\n\nRaw SQL writes are left out.\n`;
const correctedBody = body.replace("are left out", "are caught too");
const before = { title: "Lint Round writes, not raw SQL", body };

describe("planCorrection", () => {
  it("posts the corrected body alone when the title still holds", () => {
    expect(planCorrection(before, before, { body: correctedBody })).toEqual({
      edit: { body: correctedBody },
      notes: [],
    });
  });

  it("posts a corrected title without the file's trailing newline", () => {
    expect(
      planCorrection(before, before, { title: "Lint Round writes\n" }),
    ).toEqual({ edit: { title: "Lint Round writes" }, notes: [] });
  });

  it("posts nothing when the review wrote no correction", () => {
    expect(planCorrection(before, before, {})).toEqual({ edit: {}, notes: [] });
  });

  it.each([
    ["blank", " \n"],
    ["an unchanged copy", `${body}\n`],
    ["an unchanged copy with other line endings", body.replace(/\n/g, "\r\n")],
  ])("posts nothing when the file is %s", (_, file) => {
    expect(planCorrection(before, before, { body: file })).toEqual({
      edit: {},
      notes: [],
    });
  });

  it("keeps a body someone edited during the run, and says so", () => {
    const now = { ...before, body: `${body}\nTested on my phone.` };

    expect(planCorrection(before, now, { body: correctedBody })).toEqual({
      edit: {},
      notes: [
        "A fix made the PR's body false, but the body was **not updated**: someone edited it during this run.",
      ],
    });
  });

  it("still corrects the body when only the title was edited during the run", () => {
    const now = { ...before, title: "A better title" };

    expect(
      planCorrection(before, now, {
        title: "Lint Round writes",
        body: correctedBody,
      }),
    ).toEqual({
      edit: { body: correctedBody },
      notes: [
        "A fix made the PR's title false, but the title was **not updated**: someone edited it during this run.",
      ],
    });
  });

  it.each([
    ["drops", correctedBody.replace(`${table}\n\n`, "")],
    ["changes", correctedBody.replace("Closes #521", "Closes #522")],
    ["adds a row to", correctedBody.replace(table, `${table}\n| a | b |`)],
    ["names another ticket above", `Fixes #522.\n\n${correctedBody}`],
    ["puts another table above", `| a |\n| --- |\n\n${correctedBody}`],
  ])("posts no body that %s the first table or its ticket", (_, file) => {
    expect(planCorrection(before, before, { body: file })).toEqual({
      edit: {},
      notes: [
        "A fix made the PR's body false, but the body was **not updated**: the correction changed its first table or the ticket it closes.",
      ],
    });
  });

  it("accepts a correction whose line endings differ from the body's", () => {
    const crlf = { ...before, body: body.replace(/\n/g, "\r\n") };

    expect(planCorrection(crlf, crlf, { body: correctedBody }).edit).toEqual({
      body: correctedBody,
    });
  });

  it("corrects a line above the table that has a pipe in it", () => {
    const piped = { ...before, body: `Raw | ORM\n\n${body}` };
    const file = `ORM | raw\n\n${body}`;

    expect(planCorrection(piped, piped, { body: file }).edit).toEqual({
      body: file,
    });
  });

  it("corrects a body that has no table and closes no ticket", () => {
    const plain = { ...before, body: "Left out: raw SQL." };

    expect(planCorrection(plain, plain, { body: "Catches raw SQL." })).toEqual({
      edit: { body: "Catches raw SQL." },
      notes: [],
    });
  });
});
