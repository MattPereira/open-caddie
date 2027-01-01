// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { AnswerForPlayer } from "./answer-for-player";

const { answerForPlayer, push } = vi.hoisted(() => ({
  answerForPlayer: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({
  answerForPlayer,
  setAvailabilityEmailOptOut: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  useRouter: () => ({ push }),
}));

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  show();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  answerForPlayer.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

const show = ({ hasAnswered = false } = {}) =>
  act(() =>
    root.render(
      <AnswerForPlayer
        clubId={3}
        requestId={7}
        days={[
          { day: "2027-01-09", canPlay: [] },
          { day: "2027-01-10", canPlay: [] },
        ]}
        player={{
          playerId: "ron",
          name: "Ron Becker",
          hasAnswered,
          canPlayDays: ["2027-01-10"],
          isEmailed: false,
          hasEmail: true,
          hasOptedOut: false,
        }}
        returnPath="/back?tab=manage"
      />,
    ),
  );

const text = () => document.body.textContent;
const wayBack = () =>
  document.querySelector('a[href="/back?tab=manage"]')?.textContent;
const button = (name: string) =>
  required(
    [...document.querySelectorAll("button")].find((b) =>
      (b.ariaLabel ?? b.textContent ?? "").startsWith(name),
    ),
    name,
  );
const press = (name: string) => act(async () => button(name).click());

it("names the Player, starts from their days, saves for them and goes back", async () => {
  answerForPlayer.mockResolvedValue({ ok: true });
  expect(document.querySelector("h1")?.textContent).toBe(
    "Ron Becker's Availability",
  );
  expect(text()).toContain("Tap the days they can play.");
  expect(wayBack()).toBe("Cancel");
  expect(document.querySelector("[role=switch]")).not.toBeNull();
  expect(button("Sunday, January 10").ariaLabel).toBe(
    "Sunday, January 10, 1 can play, including Ron Becker",
  );

  await press("Saturday, January 9");
  await press("Sunday, January 10");
  await press("Save");
  expect(answerForPlayer).toHaveBeenCalledExactlyOnceWith({
    requestId: 7,
    playerId: "ron",
    canPlayDays: ["2027-01-09"],
  });
  expect(push).toHaveBeenCalledExactlyOnceWith("/back?tab=manage");
});

it("saves that they can't play any day", async () => {
  answerForPlayer.mockResolvedValue({ ok: true });
  await press("Sunday, January 10");
  await press("Can't play any");
  expect(answerForPlayer).toHaveBeenCalledWith(
    expect.objectContaining({ canPlayDays: [] }),
  );
});

it("stays with a message when the answer is refused", async () => {
  answerForPlayer.mockResolvedValue({ ok: false, error: "Not allowed." });
  await press("Save");
  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Not allowed.",
  );
  expect(push).not.toHaveBeenCalled();
});

it("offers the way back instead of Save while the picks match a saved answer", async () => {
  show({ hasAnswered: true });
  expect(wayBack()).toBe("Go back");
  expect(text()).not.toContain("Tap the days they can play.");

  await press("Saturday, January 9");
  expect(wayBack()).toBe("Cancel");
  expect(button("Save").disabled).toBe(false);
});
