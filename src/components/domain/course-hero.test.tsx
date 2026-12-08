import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CourseHero, HeroFrame } from "./course-hero";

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

describe("CourseHero", () => {
  it("shows a placeholder icon on the hero token when the course has no photo", () => {
    const html = renderToStaticMarkup(
      createElement(CourseHero, {
        courseName: "Bethpage Black",
        courseImgUrl: null,
        showLabel: true,
      }),
    );

    expect(html).toContain("bg-hero");
    expect(html).toContain("<svg");
    expect(html).not.toContain("<img");
    expect(html).toContain("Bethpage Black");
  });

  it("hides the course name unless asked or dated", () => {
    const html = renderToStaticMarkup(
      createElement(CourseHero, {
        courseName: "Bethpage Black",
        courseImgUrl: null,
      }),
    );

    expect(html).not.toContain("Bethpage Black");
  });
});

describe("CourseHero photo", () => {
  function photoAlt(courseName: string | null) {
    const html = renderToStaticMarkup(
      createElement(CourseHero, {
        courseName,
        courseImgUrl: "/poipu-bay.jpg",
      }),
    );
    return html.match(/<img[^>]*\balt="([^"]*)"/)?.[1];
  }

  it("describes the photo by the course name", () => {
    expect(photoAlt("Bethpage Black")).toBe("Bethpage Black");
  });

  it("falls back to a generic description without a course name", () => {
    expect(photoAlt(null)).toBe("Course");
  });
});
