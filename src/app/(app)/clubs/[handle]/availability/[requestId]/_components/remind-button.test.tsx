// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { RemindButton } from "./remind-button";

const { remindUnansweredPlayers } = vi.hoisted(() => ({
  remindUnansweredPlayers: vi.fn(),
}));

vi.mock("@/app/(app)/clubs/actions", () => ({ remindUnansweredPlayers }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {} }));

let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(<RemindButton requestId={7} hasUnanswered />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  remindUnansweredPlayers.mockReset();
  vi.unstubAllGlobals();
});

const press = () =>
  act(async () => required(document.querySelector("button"), "button").click());
const status = () => document.querySelector("output")?.textContent;
const alert = () => document.querySelector("[role=alert]")?.textContent;

it("reminds about its request and says how many were emailed", async () => {
  remindUnansweredPlayers.mockResolvedValue({ ok: true, emailedCount: 1 });
  await press();
  expect(remindUnansweredPlayers).toHaveBeenCalledWith(7);
  expect(status()).toBe("Emailed 1 player.");
  expect(alert()).toBeUndefined();
});

it("shows why a reminder wasn't sent, until it is", async () => {
  remindUnansweredPlayers.mockResolvedValue({ ok: false, error: "Quota." });
  await press();
  expect(alert()).toBe("Quota.");
  expect(status()).toBe("");
  remindUnansweredPlayers.mockResolvedValue({ ok: true, emailedCount: 2 });
  await press();
  expect(alert()).toBeUndefined();
  expect(status()).toBe("Emailed 2 players.");
});

it("warns that some may have been emailed when the request fails", async () => {
  remindUnansweredPlayers.mockRejectedValue(new Error("offline"));
  await press();
  expect(alert()).toBe(
    "Something went wrong. Some Players may have been emailed already.",
  );
});
