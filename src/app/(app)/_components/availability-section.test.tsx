import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AvailabilitySection } from "./availability-section";

const request = {
  id: 4,
  clubHandle: "mulligan-mafia",
  clubName: "Mulligan Mafia",
  clubLogo: null,
  days: [{ day: "2027-01-30" }, { day: "2027-02-06" }],
};

function render(requests: (typeof request)[]) {
  return renderToStaticMarkup(createElement(AvailabilitySection, { requests }));
}

describe("Home's Availability cards", () => {
  it("name each Club and link to its request's Availability page", () => {
    const html = render([
      request,
      {
        ...request,
        id: 7,
        clubHandle: "handicap-hustlers",
        clubName: "Handicap Hustlers",
      },
    ]);

    expect(html.match(/<h2/g)).toHaveLength(1);
    for (const [name, href] of [
      ["Mulligan Mafia", "/clubs/mulligan-mafia/availability/4"],
      ["Handicap Hustlers", "/clubs/handicap-hustlers/availability/7"],
    ]) {
      expect(html).toContain(`>${name}</p>`);
      expect(html).toMatch(
        new RegExp(
          `<a[^>]*aria-label="Choose my days, ${name}"[^>]*href="${href}"`,
        ),
      );
    }
  });

  it("say which months the days are in", () => {
    expect(render([request])).toContain("January and February");
  });

  it("show nothing when no request is unanswered", () => {
    expect(render([])).toBe("");
  });
});
