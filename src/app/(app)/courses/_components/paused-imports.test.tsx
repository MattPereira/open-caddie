import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { PausedImports } from "./paused-imports";

const render = (imports: Parameters<typeof PausedImports>[0]["imports"]) =>
  renderToStaticMarkup(createElement(PausedImports, { imports }));

it("links each paused import by Course name", () => {
  const links = render([
    { id: "import-1", courseName: "Pebble" },
    { id: "import-2", courseName: "Sawgrass" },
  ]).match(/<a.*?<\/a>/g);

  expect(links).toEqual([
    expect.stringMatching(/href="\/courses\/imports\/import-1".*>Pebble</),
    expect.stringMatching(/href="\/courses\/imports\/import-2".*>Sawgrass</),
  ]);
});

it("shows nothing without one", () => {
  expect(render([])).toBe("");
});
