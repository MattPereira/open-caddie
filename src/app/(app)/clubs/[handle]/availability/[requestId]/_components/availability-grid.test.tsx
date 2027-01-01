// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { AvailabilityGrid } from "./availability-grid";
import type { GridRequest } from "./day-grid";

const { answerAvailabilityRequest } = vi.hoisted(() => ({
  answerAvailabilityRequest: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ answerAvailabilityRequest }));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  usePathname: () => "/request",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const player = (name: string, enteredBy: string | null = null) => ({
  playerId: name,
  name,
  enteredBy,
});

const REQUEST: GridRequest = {
  id: 7,
  days: [
    { day: "2027-01-09", canPlay: [player("Al")] },
    { day: "2027-01-10", canPlay: [player("Al"), player("Bev", "Dana")] },
  ],
  askedCount: 3,
  answeredCount: 2,
  viewer: { playerId: "Ron", hasAnswered: false, canPlayDays: [] },
};

const scrollIntoView = vi.fn();
let root: Root;

beforeEach(() => {
  window.history.replaceState(null, "", "/request");
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("CSS", { escape: (name: string) => name });
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  answerAvailabilityRequest.mockReset();
  scrollIntoView.mockReset();
  vi.unstubAllGlobals();
});

const show = (
  viewer: Partial<GridRequest["viewer"]> | null,
  days = REQUEST.days,
  manage?: React.ReactNode,
) =>
  act(() =>
    root.render(
      <AvailabilityGrid
        clubName="Mulligan Mafia"
        request={{
          ...REQUEST,
          days,
          viewer: viewer && { ...required(REQUEST.viewer, "v"), ...viewer },
        }}
        manage={manage}
      />,
    ),
  );

const text = () => document.body.textContent;
const findButton = (name: string) =>
  [...document.querySelectorAll("button:not(h3 button)")].find((b) =>
    (b.ariaLabel ?? b.textContent ?? "").startsWith(name),
  );
const button = (name: string) =>
  required(findButton(name), name) as HTMLButtonElement;
const findRow = (day: string) =>
  [...document.querySelectorAll("h3 button")].find((b) =>
    b.textContent?.startsWith(day),
  );
const row = (day: string) => required(findRow(day), day) as HTMLButtonElement;
const openRows = () =>
  [...document.querySelectorAll('h3 button[aria-expanded="true"]')].map(
    (b) => b.textContent,
  );
const names = () =>
  [...document.querySelectorAll("li")].map((li) => li.textContent);
const homeLink = () => document.querySelector('a[href="/"]');
const press = (name: string) => act(async () => button(name).click());

describe("answering", () => {
  it("offers Save once a day is picked, and counts the Player in", async () => {
    show({});
    expect(text()).toContain("Tap the days you can play");
    expect(homeLink()).toBeNull();
    expect(findButton("Save")).toBeUndefined();

    await press("Saturday, January 9");
    expect(findButton("I can't play any of these")).toBeUndefined();
    expect(button("Save").disabled).toBe(false);
    expect(button("Saturday, January 9").ariaLabel).toBe(
      "Saturday, January 9, 2 can play, including you",
    );

    await press("Saturday, January 9");
    expect(findButton("Save")).toBeUndefined();
  });

  it.each([
    [["Saturdays", "Save"], ["2027-01-09"]],
    [["Sundays", "Save"], ["2027-01-10"]],
    [
      ["Saturdays", "Sundays", "Save"],
      ["2027-01-09", "2027-01-10"],
    ],
    [["I can't play any of these"], []],
  ])("pressing %j saves %j", async (presses, canPlayDays) => {
    answerAvailabilityRequest.mockResolvedValue({ ok: true });
    show({});
    for (const name of presses) await press(name);
    expect(answerAvailabilityRequest).toHaveBeenCalledWith({
      requestId: 7,
      canPlayDays,
    });

    show({ hasAnswered: true, canPlayDays });
    expect(findButton("Save")).toBeUndefined();
    expect(text()).not.toContain("Tap the days you can play");
    expect(document.activeElement).toBe(homeLink());
    expect(homeLink()).not.toBeNull();
  });

  it("picks the rest of a weekday, then unpicks them all, leaving the other weekday", async () => {
    show({ canPlayDays: ["2027-01-09", "2027-01-10"] }, [
      ...REQUEST.days,
      { day: "2027-01-16", canPlay: [] },
    ]);
    expect(button("Saturdays").ariaPressed).toBe("false");
    expect(button("Sundays").ariaPressed).toBe("true");

    await press("Saturdays");
    expect(button("Saturdays").ariaPressed).toBe("true");
    expect(button("Saturday, January 9").ariaPressed).toBe("true");
    expect(button("Saturday, January 16").ariaPressed).toBe("true");

    await press("Saturdays");
    expect(button("Saturday, January 9").ariaPressed).toBe("false");
    expect(button("Saturday, January 16").ariaPressed).toBe("false");
    expect(button("Sunday, January 10").ariaPressed).toBe("true");
  });

  it("unpicks one day at a time", async () => {
    show({ canPlayDays: ["2027-01-09", "2027-01-10"] });
    await press("Saturday, January 9");
    expect(button("Saturday, January 9").ariaPressed).toBe("false");
    expect(button("Sunday, January 10").ariaPressed).toBe("true");
  });

  it("has no button for a weekday that isn't asked about", () => {
    show({}, [{ day: "2027-01-09", canPlay: [] }]);
    expect(findButton("Saturdays")).toBeDefined();
    expect(findButton("Sundays")).toBeUndefined();
  });

  it("starts from the days picked in an earlier request", async () => {
    answerAvailabilityRequest.mockResolvedValue({ ok: true });
    show({ canPlayDays: ["2027-01-10"] });
    expect(button("Sunday, January 10").ariaPressed).toBe("true");
    expect(button("Save").disabled).toBe(false);
    await press("Sunday, January 10");
    await press("Saturday, January 9");
    await press("Save");
    expect(answerAvailabilityRequest).toHaveBeenCalledWith({
      requestId: 7,
      canPlayDays: ["2027-01-09"],
    });
  });

  it("says why an answer was refused and keeps the picks", async () => {
    answerAvailabilityRequest.mockResolvedValue({
      ok: false,
      error: "That day has passed.",
    });
    show({});
    await press("Saturday, January 9");
    await press("Save");
    expect(text()).toContain("That day has passed.");
    expect(button("Saturday, January 9").ariaPressed).toBe("true");
  });

  it("drops a refusal once the picks are back to what's saved", async () => {
    answerAvailabilityRequest.mockResolvedValue({
      ok: false,
      error: "That day has passed.",
    });
    show({ hasAnswered: true, canPlayDays: [] });
    await press("Saturday, January 9");
    await press("Save");
    expect(text()).toContain("That day has passed.");
    await press("Saturday, January 9");
    expect(text()).not.toContain("That day has passed.");
  });

  it("offers another try when the save fails", async () => {
    answerAvailabilityRequest.mockRejectedValue(new Error("offline"));
    show({});
    await press("Saturday, January 9");
    await press("Save");
    expect(text()).toContain("We couldn't save these days. Please try again.");
    expect(button("Save").disabled).toBe(false);

    answerAvailabilityRequest.mockReturnValue(new Promise(() => {}));
    await press("Save");
    expect(text()).not.toContain("We couldn't save these days.");
    expect(button("Save").disabled).toBe(true);
  });
});

describe("changing a saved answer", () => {
  it("swaps Go to Home for Save until the picks match what's saved", async () => {
    show({ hasAnswered: true, canPlayDays: ["2027-01-09"] });
    expect(button("Saturday, January 9").ariaPressed).toBe("true");
    expect(homeLink()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);

    await press("Sunday, January 10");
    expect(homeLink()).toBeNull();
    expect(button("Save").disabled).toBe(false);

    await press("Saturday, January 9");
    expect(button("Save").disabled).toBe(false);

    await press("Sunday, January 10");
    expect(button("I can't play any of these").disabled).toBe(false);

    await press("Saturday, January 9");
    expect(homeLink()).not.toBeNull();
    expect(document.activeElement).not.toBe(homeLink());
  });
});

const tabs = () =>
  [...document.querySelectorAll("[role=tab]")].map((tab) => tab.textContent);

it("keeps who can play off the Days tab", () => {
  show({});
  expect(tabs()).toEqual(["Days", "Players"]);
  expect(openRows()).toEqual([]);
  expect(text()).not.toContain("Who can play");
});

it.each([
  ["an asked Player", {}, ["Days", "Players", "Manage"]],
  ["anyone else", null, ["Players", "Manage"]],
])("adds a Manage tab for %s who can manage", (_, viewer, expected) => {
  window.history.replaceState(null, "", "/request?tab=manage");
  show(viewer, REQUEST.days, <p>Controls</p>);
  expect(tabs()).toEqual(expected);
  expect(text()).toContain("Controls");
});

describe("who can play", () => {
  beforeEach(() =>
    window.history.replaceState(null, "", "/request?tab=players"),
  );

  it("opens the fullest day, says who entered an answer, and opens one day at a time", async () => {
    show({ hasAnswered: true });
    expect(openRows()).toEqual(["Sunday, January 102 players"]);
    expect(names()).toEqual(["Al", "Beventered by Dana"]);

    await act(async () => row("Saturday, January 9").click());
    expect(openRows()).toEqual(["Saturday, January 91 player"]);
    expect(names()).toEqual(["Al"]);

    await act(async () => row("Saturday, January 9").click());
    expect(openRows()).toEqual([]);
  });

  it("brings an opened day into view, but not a closed one", () => {
    show({ hasAnswered: true });
    const finishAnimation = (day: string) =>
      act(() =>
        row(day).dispatchEvent(new Event("animationend", { bubbles: true })),
      );
    finishAnimation("Saturday, January 9");
    expect(scrollIntoView).not.toHaveBeenCalled();
    finishAnimation("Sunday, January 10");
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it("says how many have answered", () => {
    show({ hasAnswered: true });
    expect(text()).toContain("2 of 3 players have answered so far");
    expect(text()).not.toContain("Only Mulligan Mafia's");
  });

  it("shows each day's number of players on its tile", () => {
    show({ hasAnswered: true });
    expect(button("Saturday, January 9").textContent).toBe("Jan 91 player");
    expect(button("Sunday, January 10").textContent).toBe("Jan 102 players");
  });

  it("says when nobody can play a day", () => {
    show({ hasAnswered: true }, [{ day: "2027-01-09", canPlay: [] }]);
    expect(button("Saturday, January 9").ariaLabel).toBe(
      "Saturday, January 9, 0 can play",
    );
    expect(text()).toContain("Nobody yet");
  });

  it("lets a Player who isn't asked look but not answer", () => {
    show(null);
    expect(tabs()).toEqual([]);
    expect(text()).toContain("Who can play in January");
    expect(text()).not.toContain("Your Availability");
    expect(openRows()).toEqual(["Sunday, January 102 players"]);
    expect(text()).toContain(
      "Only Mulligan Mafia's Club Members and past Guests can add their days.",
    );
    expect(homeLink()).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
    expect(document.querySelectorAll("[aria-pressed]")).toHaveLength(0);
    expect(findButton("Save")).toBeUndefined();
  });
});
