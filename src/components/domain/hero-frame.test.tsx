import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HeroFrame } from "./hero-frame";

describe("HeroFrame", () => {
  it("lays the scrim between the media and the text, on the hero token", () => {
    const html = renderToStaticMarkup(
      createElement(
        HeroFrame,
        { media: createElement("img", { alt: "media" }) },
        createElement("h1", null, "Title"),
      ),
    );

    expect(html).toMatch(/^<div class="[^"]*\bbg-hero\b/);
    const media = html.indexOf("<img");
    const scrim = html.indexOf('aria-hidden="true"');
    const title = html.indexOf("<h1>");
    expect(media).toBeGreaterThan(-1);
    expect(scrim).toBeGreaterThan(media);
    expect(title).toBeGreaterThan(scrim);
  });
});
