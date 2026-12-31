// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import type { AvailabilityRequestView } from "@/modules/availability/server";
import { AvailabilityGrid } from "./availability-grid";

const { answerAvailabilityRequest } = vi.hoisted(() => ({
  answerAvailabilityRequest: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ answerAvailabilityRequest }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

const player = (name: string, enteredBy: string | null = null) => ({
  playerId: name,
  name,
  enteredBy,
});

const REQUEST: AvailabilityRequestView = {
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
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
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
  viewer: Partial<AvailabilityRequestView["viewer"]> | null,
  days = REQUEST.days,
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
      />,
    ),
  );

const text = () => document.body.textContent;
const findButton = (name: string) =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.ariaLabel ?? b.textContent ?? "").startsWith(name),
  );
const button = (name: string) => required(findButton(name), name);
const pressedDays = () =>
  [...document.querySelectorAll('[aria-pressed="true"]')].map(
    (b) => b.ariaLabel,
  );
const names = () =>
  [...document.querySelectorAll("li")].map((li) => li.textContent);
const press = (name: string) => act(async () => button(name).click());

describe("answering", () => {
  it("offers Save once a day is picked, and counts the Player in", async () => {
    show({});
    expect(text()).toContain("Tap the days you can play");
    expect(findButton("Save")).toBeUndefined();
    expect(findButton("Cancel")).toBeUndefined();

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
    expect(text()).toContain("Who can play in January");
    expect(text()).toContain("Saved.");
    expect(document.activeElement?.textContent).toBe("Who can play in January");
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

  it("offers another try when the save fails", async () => {
    answerAvailabilityRequest.mockRejectedValue(new Error("offline"));
    show({});
    await press("Saturday, January 9");
    await press("Save");
    expect(text()).toContain("We couldn't save your days. Please try again.");
    expect(button("Save").disabled).toBe(false);

    answerAvailabilityRequest.mockReturnValue(new Promise(() => {}));
    await press("Save");
    expect(text()).not.toContain("We couldn't save your days.");
    expect(button("Save").disabled).toBe(true);
  });
});

describe("who can play", () => {
  it("opens the fullest day, says who entered an answer, and brings a tapped day into view", async () => {
    show({ hasAnswered: true });
    expect(pressedDays()).toEqual(["Sunday, January 10, 2 can play"]);
    expect(names()).toEqual(["Al", "Beventered by Dana"]);
    expect(text()).not.toContain("Saved.");
    expect(document.activeElement).toBe(document.body);

    expect(scrollIntoView).not.toHaveBeenCalled();

    await press("Saturday, January 9");
    expect(pressedDays()).toEqual(["Saturday, January 9, 1 can play"]);
    expect(names()).toEqual(["Al"]);
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it("shows each day's number of players", () => {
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

  it("marks only the days the Player can play as theirs", () => {
    show({ playerId: "Bev", hasAnswered: true });
    expect(button("Saturday, January 9").ariaLabel).toBe(
      "Saturday, January 9, 1 can play",
    );
    expect(button("Sunday, January 10").ariaLabel).toBe(
      "Sunday, January 10, 2 can play, including you",
    );
  });

  it("goes back to answering from Change my days", async () => {
    show({ hasAnswered: true, canPlayDays: ["2027-01-09"] });
    await press("Change my days");
    expect(button("Saturday, January 9").ariaPressed).toBe("true");
    expect(button("Save").disabled).toBe(false);
  });

  it("drops the changes on Cancel, which only a Player who has answered sees", async () => {
    show({ hasAnswered: true, canPlayDays: ["2027-01-09"] });
    await press("Change my days");
    await press("Sunday, January 10");
    await press("Cancel");
    expect(answerAvailabilityRequest).not.toHaveBeenCalled();
    expect(text()).toContain("Who can play in January");
    expect(text()).not.toContain("Saved.");

    await press("Change my days");
    expect(button("Sunday, January 10").ariaPressed).toBe("false");
  });

  it("lets a Player who isn't asked look but not answer", () => {
    show(null);
    expect(pressedDays()).toEqual(["Sunday, January 10, 2 can play"]);
    expect(text()).toContain(
      "Only Mulligan Mafia's Club Members and past Guests can add their days.",
    );
    expect(findButton("Change my days")).toBeUndefined();
    expect(findButton("Save")).toBeUndefined();
  });
});
