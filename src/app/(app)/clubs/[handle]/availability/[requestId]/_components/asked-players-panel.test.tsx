// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import type { AskedPlayer } from "@/modules/availability/server";
import { AskedPlayersPanel } from "./asked-players-panel";

const asked = (
  name: string,
  overrides: Partial<AskedPlayer> = {},
): AskedPlayer => ({
  playerId: name.toLowerCase(),
  name,
  hasAnswered: false,
  canPlayDays: [],
  isEmailed: true,
  hasOptedOut: false,
  ...overrides,
});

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
  vi.unstubAllGlobals();
});

const show = (...players: AskedPlayer[]) =>
  act(() =>
    root.render(
      <AskedPlayersPanel
        requestPath="/clubs/a/availability/7"
        players={players}
      />,
    ),
  );

const groups = () =>
  [...document.querySelectorAll("section")].map((section) => [
    document.getElementById(
      required(section.getAttribute("aria-labelledby"), "label"),
    )?.textContent,
    ...[...section.querySelectorAll("li")].map((row) =>
      [...row.querySelectorAll("p")].map((p) => p.textContent).join(": "),
    ),
  ]);

it("groups the Players by whether they've answered, and notes who gets no email", () => {
  show(
    asked("Ron"),
    asked("Zoe", { isEmailed: false }),
    asked("Scottie", { isEmailed: false, hasOptedOut: true }),
    asked("Jon", { hasOptedOut: true }),
    asked("Al", { hasAnswered: true, isEmailed: false }),
    asked("Bev", { hasAnswered: true, isEmailed: false, hasOptedOut: true }),
  );
  expect(groups()).toEqual([
    [
      "4 haven't answered",
      "Ron",
      "Zoe: Not emailed",
      "Scottie: Not emailed, emails off",
      "Jon: Emails off",
    ],
    ["2 answered", "Al", "Bev: Emails off"],
  ]);
});

it("leaves out a group with nobody in it", () => {
  show(asked("Ron"));
  expect(groups()).toEqual([["1 hasn't answered", "Ron"]]);
  show(asked("Ron", { hasAnswered: true }));
  expect(groups()).toEqual([["1 answered", "Ron"]]);
});

it("links to answering for each Player, and Home", () => {
  show(asked("Ron"), asked("Al", { hasAnswered: true }));
  expect(
    [...document.querySelectorAll("a")].map((a) => [
      a.ariaLabel ?? a.textContent,
      a.getAttribute("href"),
    ]),
  ).toEqual([
    ["Answer for Ron", "/clubs/a/availability/7/players/ron"],
    ["Answer for Al", "/clubs/a/availability/7/players/al"],
    ["Go to Home", "/"],
  ]);
});
