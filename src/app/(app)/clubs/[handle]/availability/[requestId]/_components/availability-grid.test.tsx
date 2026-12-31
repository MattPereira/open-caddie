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

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  answerAvailabilityRequest.mockReset();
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
const openDays = () =>
  [...document.querySelectorAll('[aria-expanded="true"]')].map(
    (b) => b.ariaLabel,
  );
const names = () =>
  [...document.querySelectorAll("li")].map((li) => li.textContent);
const press = (name: string) => act(async () => button(name).click());

describe("answering", () => {
  it("keeps Save off until the Player picks something", async () => {
    show({});
    expect(text()).toContain("Tap the days you can play");
    expect(text()).toContain("Tap a day, or tap None of these");
    expect(button("Save").disabled).toBe(true);
    expect(findButton("Cancel")).toBeUndefined();

    await press("Saturday, January 9");
    expect(button("Save").disabled).toBe(false);
    expect(button("Saturday, January 9").ariaLabel).toBe(
      "Saturday, January 9, 2 can play, including you",
    );
    expect(text()).toContain("You can play 1 day");
  });

  it.each([
    ["Any of these", ["2027-01-09", "2027-01-10"]],
    ["None of these", []],
  ])("saves %s", async (name, canPlayDays) => {
    answerAvailabilityRequest.mockResolvedValue({ ok: true });
    show({});
    await press(name);
    await press("Save");
    expect(answerAvailabilityRequest).toHaveBeenCalledWith({
      requestId: 7,
      canPlayDays,
    });
    expect(text()).toContain("Who can play in January");
    expect(text()).toContain("Your days are saved");
    expect(document.activeElement?.textContent).toBe("Who can play in January");
  });

  it("shows None of these as picked until a day is tapped, and untaps one day at a time", async () => {
    show({});
    expect(button("None of these").ariaPressed).toBe("false");
    await press("None of these");
    expect(button("None of these").ariaPressed).toBe("true");
    expect(text()).toContain("You can't play any of these days");

    await press("Any of these");
    expect(button("Any of these").ariaPressed).toBe("true");
    expect(text()).toContain("You can play 2 days");
    expect(button("None of these").ariaPressed).toBe("false");
    await press("Saturday, January 9");
    expect(button("Any of these").ariaPressed).toBe("false");
    expect(button("Saturday, January 9").ariaPressed).toBe("false");
    expect(button("Sunday, January 10").ariaPressed).toBe("true");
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
    await press("None of these");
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
  it("opens the fullest day, says who entered an answer, and opens and closes a tapped day", async () => {
    show({ hasAnswered: true });
    expect(openDays()).toEqual(["Sunday, January 10, 2 can play"]);
    expect(names()).toEqual(["Al", "Beventered by Dana"]);
    expect(text()).not.toContain("Your days are saved");
    expect(document.activeElement).toBe(document.body);

    await press("Saturday, January 9");
    expect(openDays()).toEqual([
      "Saturday, January 9, 1 can play",
      "Sunday, January 10, 2 can play",
    ]);
    await press("Sunday, January 10");
    expect(openDays()).toEqual(["Saturday, January 9, 1 can play"]);
    expect(names()).toEqual(["Al"]);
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
    expect(button("Saturday, January 9").textContent).not.toContain("You");
    expect(button("Sunday, January 10").textContent).toContain("You can play");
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
    expect(text()).not.toContain("Your days are saved");

    await press("Change my days");
    expect(button("Sunday, January 10").ariaPressed).toBe("false");
  });

  it("lets a Player who isn't asked look but not answer", () => {
    show(null);
    expect(openDays()).toEqual(["Sunday, January 10, 2 can play"]);
    expect(text()).toContain(
      "Only Mulligan Mafia's Club Members and past Guests can add their days.",
    );
    expect(findButton("Change my days")).toBeUndefined();
    expect(findButton("Save")).toBeUndefined();
  });
});
