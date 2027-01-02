import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ActiveRound } from "../_lib/active-round";
import type { HomeEvent } from "../_lib/home-events";
import { ActiveRoundSections, EventHeadlineCard } from "./headline";

vi.mock("@/components/features/scores/round-scores-table", () => ({
  RoundScoresTable: () => null,
}));
vi.mock("@/app/(app)/tournaments/actions", () => ({
  joinTournament: vi.fn(),
}));

const event: HomeEvent = {
  kind: "tournament",
  href: "/tournaments/8",
  date: "2026-12-27",
  status: "today",
  title: "Mulligan Mafia",
  clubLogo: null,
  courseName: "TPC Sawgrass",
  detail: "4 Players",
  viewerStrokes: null,
  joinableTournamentId: null,
  players: [],
  leaders: [],
};

const activeRound = {
  event: { kind: "tournament", id: 8 },
  playHref: "/rounds/1/play",
  round: { recordedStrokesCount: 0 },
} as unknown as ActiveRound;

function headings(html: string) {
  return [...html.matchAll(/<(h[1-6])[^>]*>([^<]*)</g)].map(
    ([, level, text]) => `${level} ${text}`,
  );
}

const startedRound = {
  ...activeRound,
  round: { recordedStrokesCount: 1 },
} as unknown as ActiveRound;

function renderActive(round: ActiveRound) {
  return renderToStaticMarkup(
    createElement(ActiveRoundSections, { activeRound: round, event }),
  );
}

describe("a live Round on home", () => {
  it("is played from its Event's card, whose top still links to the Event", () => {
    const html = renderActive(activeRound);

    expect(html).toMatch(/href="\/rounds\/1\/play">.*Play round</);
    expect(html).toContain('href="/tournaments/8"');
    expect(html).not.toContain("See Tournament");
  });

  it("is finished from there once a score is in", () => {
    expect(renderActive(startedRound)).toMatch(
      /href="\/rounds\/1\/play">.*Finish your round</,
    );
  });
});

describe("home heading order", () => {
  it("leads with the Event alone before a score is in", () => {
    expect(headings(renderActive(activeRound))).toEqual(["h1 Tournament"]);
  });

  it("follows the Event with the scores once one is in", () => {
    expect(headings(renderActive(startedRound))).toEqual([
      "h1 Tournament",
      "h2 Round in Progress",
    ]);
  });

  it("makes the Event the h1 when no Round is live", () => {
    const html = renderToStaticMarkup(
      createElement(EventHeadlineCard, { event, headingLevel: "h1" }),
    );

    expect(headings(html)).toEqual(["h1 Tournament"]);
  });
});

describe("home Event card", () => {
  function renderHeadline(headlineEvent: HomeEvent) {
    return renderToStaticMarkup(
      createElement(EventHeadlineCard, {
        event: headlineEvent,
        headingLevel: "h2",
      }),
    );
  }

  it("heads a Tournament with its Course, then its Club and date", () => {
    const html = renderHeadline(event);

    expect(html).toMatch(/>TPC Sawgrass<\/span>.*>Mulligan Mafia<\/p>/);
    expect(html).toContain("12/27/26");
  });

  it("leaves a Club with a logo to its logo, named for screen readers", () => {
    const html = renderHeadline({ ...event, clubLogo: "/mafia.png" });

    expect(html).toContain('<p class="sr-only">Mulligan Mafia</p>');
  });

  it("heads a Match with its sides, above how it stands", () => {
    const html = renderHeadline({
      ...event,
      kind: "match",
      title: "Woods v Nightly",
      detail: "All square",
    });

    expect(html.match(/Woods v Nightly/g)).toHaveLength(1);
    expect(html).toMatch(/>Woods v Nightly<\/p>.*>TPC Sawgrass<\/p>/);
    expect(html).toContain(">All square</p>");
  });

  it.each([
    ["upcoming", "Upcoming", "See Tournament"],
    ["today", "Today", "See Tournament"],
    ["inProgress", "In progress", "See Tournament"],
    ["completed", "Completed", "See results"],
  ] as const)("marks a Tournament that is %s", (status, label, link) => {
    const html = renderHeadline({ ...event, status });

    expect(html).toContain(`>${label}</span>`);
    expect(html).toContain(`>${link}<`);
  });
});
