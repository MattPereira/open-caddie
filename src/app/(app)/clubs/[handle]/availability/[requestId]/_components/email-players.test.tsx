// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { EmailPlayers } from "./email-players";

const actions = vi.hoisted(() => ({
  emailPlayersNotYetEmailed: vi.fn(),
  remindUnansweredPlayers: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => actions);
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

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
  for (const action of Object.values(actions)) action.mockReset();
  vi.unstubAllGlobals();
});

const ALL_EMAILED = {
  hasEmailedAnyone: true,
  toEmailCount: 0,
  optedOutCount: 0,
  noEmailCount: 0,
};
const NOBODY_EMAILED = {
  ...ALL_EMAILED,
  hasEmailedAnyone: false,
  toEmailCount: 14,
};

const show = (plan = ALL_EMAILED) =>
  act(() => root.render(<EmailPlayers requestId={7} plan={plan} />));
const button = () => document.querySelector("button");
const press = () => act(async () => required(button(), "button").click());
const notes = () =>
  [...document.querySelectorAll("p")].map((p) => p.textContent);
const status = () => document.querySelector("output")?.textContent;
const alert = () => document.querySelector("[role=alert]")?.textContent;

it("says nobody has been emailed, and who won't be and why", () => {
  show(NOBODY_EMAILED);
  expect(button()?.textContent).toBe("Email 14 Players");
  expect(notes()).toEqual(["Nobody's been emailed yet."]);
  show({
    ...NOBODY_EMAILED,
    toEmailCount: 1,
    optedOutCount: 2,
    noEmailCount: 1,
  });
  expect(button()?.textContent).toBe("Email 1 Player");
  expect(notes()).toEqual([
    "Nobody's been emailed yet.",
    "3 won't be: 2 opted out, 1 has no email.",
  ]);
});

it("offers no button when nobody can be emailed", () => {
  show({ ...NOBODY_EMAILED, toEmailCount: 0, noEmailCount: 2 });
  expect(button()).toBeNull();
  expect(notes()).toEqual([
    "Nobody's been emailed yet.",
    "2 won't be: 2 have no email.",
  ]);
});

it("offers only the reminder once everyone it can reach has been emailed", () => {
  show({ ...ALL_EMAILED, optedOutCount: 1 });
  expect(button()?.textContent).toBe("Remind those who haven't answered");
  expect(notes()).toEqual([]);
});

it("keeps saying how many were emailed when the reminder takes the button's place", async () => {
  actions.emailPlayersNotYetEmailed.mockResolvedValue({
    ok: true,
    emailedCount: 14,
  });
  show(NOBODY_EMAILED);
  await press();
  show();
  expect(actions.emailPlayersNotYetEmailed).toHaveBeenCalledWith(7);
  expect(actions.remindUnansweredPlayers).not.toHaveBeenCalled();
  expect(status()).toBe("Emailed 14 players.");
  expect(button()?.textContent).toBe("Remind those who haven't answered");
});

it("shows a refused send's error and emails those left when pressed again", async () => {
  actions.emailPlayersNotYetEmailed.mockResolvedValue({
    ok: false,
    error: "Quota.",
  });
  show(NOBODY_EMAILED);
  await press();
  show({ ...ALL_EMAILED, toEmailCount: 9, optedOutCount: 1 });
  expect(alert()).toBe("Quota.");
  expect(button()?.textContent).toBe("Email 9 Players");
  expect(notes()).toEqual(["1 won't be: 1 opted out."]);

  actions.emailPlayersNotYetEmailed.mockResolvedValue({
    ok: true,
    emailedCount: 9,
  });
  await press();
  expect(alert()).toBeUndefined();
  expect(status()).toBe("Emailed 9 players.");
});

it("reminds about its request, showing an error until it works", async () => {
  actions.remindUnansweredPlayers.mockResolvedValue({
    ok: false,
    error: "Quota.",
  });
  show();
  await press();
  expect(actions.remindUnansweredPlayers).toHaveBeenCalledWith(7);
  expect(alert()).toBe("Quota.");
  expect(status()).toBe("");
  actions.remindUnansweredPlayers.mockResolvedValue({
    ok: true,
    emailedCount: 1,
  });
  await press();
  expect(alert()).toBeUndefined();
  expect(status()).toBe("Emailed 1 player.");
  expect(actions.emailPlayersNotYetEmailed).not.toHaveBeenCalled();
});

it("warns that some may have been emailed when the request fails", async () => {
  actions.remindUnansweredPlayers.mockRejectedValue(new Error("offline"));
  show();
  await press();
  expect(alert()).toBe(
    "Something went wrong. Some Players may have been emailed already.",
  );
});
