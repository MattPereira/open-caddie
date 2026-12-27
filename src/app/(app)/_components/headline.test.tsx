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
  title: "Mulligan Mafia",
  courseName: "TPC Sawgrass",
  courseImgUrl: null,
  detail: "4 Players",
  viewerStrokes: null,
  joinableTournamentId: null,
  players: [],
  leaders: [],
};

const activeRound = {
  event: { kind: "tournament", id: 8 },
  href: "/tournaments/8",
  playHref: "/rounds/1/play",
  date: "2026-12-27",
  courseName: "TPC Sawgrass",
  courseImgUrl: null,
  round: { recordedStrokesCount: 0 },
} as unknown as ActiveRound;

function headings(html: string) {
  return [...html.matchAll(/<(h[1-6])[^>]*>([^<]*)</g)].map(
    ([, level, text]) => `${level} ${text}`,
  );
}

describe("home heading order", () => {
  it("leads with the live Round as the h1, the Event after it as an h2", () => {
    const html = renderToStaticMarkup(
      createElement(ActiveRoundSections, { activeRound, event }),
    );

    expect(headings(html)).toEqual(["h1 Your Round", "h2 Tournament"]);
  });

  it("names the live Round in progress once a score is in", () => {
    const html = renderToStaticMarkup(
      createElement(ActiveRoundSections, {
        activeRound: { ...activeRound, round: { recordedStrokesCount: 1 } },
        event,
      } as unknown as Parameters<typeof ActiveRoundSections>[0]),
    );

    expect(headings(html)).toEqual(["h1 Round in Progress", "h2 Tournament"]);
  });

  it("links from the live Round's Event to the Event", () => {
    const html = renderToStaticMarkup(
      createElement(ActiveRoundSections, { activeRound, event }),
    );

    expect(html).toMatch(/href="\/tournaments\/8">See Tournament</);
  });

  it("makes the Event the h1 when no Round is live", () => {
    const html = renderToStaticMarkup(
      createElement(EventHeadlineCard, { event, today: "2026-12-27" }),
    );

    expect(headings(html)).toEqual(["h1 Tournament"]);
  });
});

describe("home Event hero", () => {
  function renderHeadline(headlineEvent: HomeEvent) {
    return renderToStaticMarkup(
      createElement(EventHeadlineCard, {
        event: headlineEvent,
        today: "2026-12-27",
      }),
    );
  }

  it("shows a Tournament's Club across from its date", () => {
    expect(renderHeadline(event)).toMatch(
      /<p[^>]*>Mulligan Mafia<\/p><p[^>]*>12\/27\/26<\/p>/,
    );
  });

  it("shows no Club on a Match", () => {
    const html = renderHeadline({
      ...event,
      kind: "match",
      title: "Four-Ball",
    });

    expect(html).not.toMatch(/Four-Ball<\/p><p[^>]*>12\/27\/26<\/p>/);
    expect(html).toContain("12/27/26");
  });
});
