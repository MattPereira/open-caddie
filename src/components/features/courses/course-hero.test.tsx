import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CourseHero } from "./course-hero";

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

describe("CourseHero overline", () => {
  function render(overline?: string) {
    return renderToStaticMarkup(
      createElement(CourseHero, {
        courseName: "Bethpage Black",
        courseImgUrl: null,
        date: "2026-12-27",
        overline,
      }),
    );
  }

  it("puts the overline on one line in the row with the date", () => {
    const html = render("The Royal and Ancient Mulligan Mafia");

    expect(html).toMatch(
      /<p class="[^"]*\btruncate\b[^"]*">The Royal and Ancient Mulligan Mafia<\/p><p class="[^"]*\bshrink-0\b[^"]*">12\/27\/26<\/p>/,
    );
  });

  it("shows the overline on an undated hero", () => {
    const html = renderToStaticMarkup(
      createElement(CourseHero, {
        courseName: "Bethpage Black",
        courseImgUrl: null,
        overline: "Mulligan Mafia",
      }),
    );

    expect(html).toContain(">Mulligan Mafia</p>");
  });

  it("keeps the date to the right without an overline", () => {
    expect(render()).toMatch(
      /<p class="[^"]*\bml-auto\b[^"]*">12\/27\/26<\/p>/,
    );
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
