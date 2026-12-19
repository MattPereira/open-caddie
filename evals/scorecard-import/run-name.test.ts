import { describe, expect, it } from "vitest";
import {
  imageSlug,
  latestRunPerImage,
  parseRunFileName,
  runFileName,
} from "./run-name";

const date = new Date("2026-12-19T20:27:05.123Z");
const stamp = "2026-12-19T20-27-05-123Z";

describe("runFileName", () => {
  it("names a run <stamp>__<image-slug>__<model-slug>.json", () => {
    expect(
      runFileName({
        date,
        imagePath: "evals/scorecard-import/images/pebble beach.jpg",
        model: "anthropic/claude-haiku-4-5",
      }),
    ).toBe(`${stamp}__pebble_beach__anthropic_claude-haiku-4-5.json`);
  });

  it.each([
    ["images/torrey.png", "google/gemini-2.5-flash"],
    ["images/a__b.jpeg", "anthropic/claude-opus-4-7"],
    ["images/Scan.PNG", "x"],
    ["images/trailing!.webp", "a.b:c"],
  ])("parses back what it wrote for %s with %s", (imagePath, model) => {
    expect(parseRunFileName(runFileName({ date, imagePath, model }))).toEqual({
      stamp,
      imageSlug: imageSlug(imagePath),
      modelSlug: model.replace(/[^a-z0-9-_]+/gi, "_"),
    });
  });

  it("throws on a model id that would not parse back", () => {
    expect(() =>
      runFileName({ date, imagePath: "images/a.png", model: "/leading" }),
    ).toThrow(/would not parse back/);
  });
});

describe("imageSlug", () => {
  it("gives an image and its truth file the same slug, whatever the extension's case", () => {
    expect(imageSlug("images/Scan.PNG")).toBe("Scan");
    expect(imageSlug("expected/Scan.json")).toBe("Scan");
  });
});

describe("parseRunFileName", () => {
  it.each([
    ["a -- separator", `${stamp}--card--model.json`],
    ["a dropped part", `${stamp}__model.json`],
    ["a reordered name", `card__${stamp}__model.json`],
    ["another extension", `${stamp}__card__model.txt`],
    ["an empty image slug", `${stamp}____model.json`],
  ])("rejects %s", (_, fileName) => {
    expect(parseRunFileName(fileName)).toBeNull();
  });
});

describe("latestRunPerImage", () => {
  it("keeps the newest run per image, whatever order the files come in", () => {
    const older = `2026-01-02T00-00-00-000Z__card__m.json`;
    const newer = `2026-11-30T00-00-00-000Z__card__m.json`;
    const other = `2026-05-05T00-00-00-000Z__other__m.json`;
    expect(latestRunPerImage([newer, other, older])).toEqual(
      new Map([
        ["card", newer],
        ["other", other],
      ]),
    );
  });

  it("ignores files that aren't JSON", () => {
    expect(latestRunPerImage([".DS_Store"])).toEqual(new Map());
  });

  it("throws on a JSON file whose name doesn't parse", () => {
    expect(() => latestRunPerImage([`${stamp}--card--m.json`])).toThrow(
      /Can't parse run file name/,
    );
  });
});
