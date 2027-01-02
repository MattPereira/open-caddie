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
  hasAnswered: false,
  canPlayCount: 0,
};

function render(requests: (typeof request)[]) {
  return renderToStaticMarkup(
    createElement(AvailabilitySection, { requests, headingLevel: "h2" }),
  );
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
          `<a[^>]*aria-label="Update my availability, ${name}"[^>]*href="${href}"`,
        ),
      );
    }
  });

  it("say which months the days are in", () => {
    expect(render([request])).toContain("January and February");
  });

  it.each([
    [0, "You can&#x27;t play any days in January and February"],
    [1, "You can play 1 day in January and February"],
    [2, "You can play 2 days in January and February"],
  ])("stay after answering with %i days, to update them", (count, text) => {
    const html = render([
      { ...request, hasAnswered: true, canPlayCount: count },
    ]);
    expect(html).toContain(text);
    expect(html).toMatch(
      /<a[^>]*aria-label="Update my availability, Mulligan Mafia"[^>]*href="\/clubs\/mulligan-mafia\/availability\/4"/,
    );
  });

  it("show nothing when no Club has a current request", () => {
    expect(render([])).toBe("");
  });
});
