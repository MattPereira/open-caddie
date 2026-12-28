// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { typeInto } from "@/test/type-into";
import { NewPlayerForm } from "./new-player-form";

const { createPlayer, replace } = vi.hoisted(() => ({
  createPlayer: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("../../actions", () => ({ createPlayer }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));

let root: Root | undefined;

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
  renderForm(true);
});

function renderForm(canAddPlatformAdmins: boolean) {
  act(() =>
    root?.render(<NewPlayerForm canAddPlatformAdmins={canAddPlatformAdmins} />),
  );
}

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  createPlayer.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

const field = (name: string) =>
  required(
    document.querySelector<HTMLInputElement>(`input[name=${name}]`),
    name,
  );

const type = (name: string, value: string) => typeInto(field(name), value);

async function create(firstName: string, lastName: string) {
  type("email", "ada@example.com");
  type("firstName", firstName);
  type("lastName", lastName);
  await act(async () => {
    required(document.querySelector("form"), "form").requestSubmit();
  });
}

it("creates a Player without a photo and opens their page", async () => {
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: true });
  await create("Ada", "Van Dyke");

  expect(createPlayer).toHaveBeenCalledWith({
    email: "ada@example.com",
    firstName: "Ada",
    lastName: "Van Dyke",
    username: "ada-van-dyke",
    image: "",
    platformAdmin: false,
  });
  expect(replace).toHaveBeenCalledWith("/players/player-1");
});

it("makes a username the server accepts from accents and apostrophes", async () => {
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: true });
  await create("José", "O'Brien");

  expect(createPlayer).toHaveBeenCalledWith(
    expect.objectContaining({
      firstName: "José",
      lastName: "O'Brien",
      username: "jose-o-brien",
    }),
  );
});

it("shows why the server refused and stays on the page", async () => {
  createPlayer.mockResolvedValue({ ok: false, error: "Email in use." });
  await create("Ada", "Van Dyke");

  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Email in use.",
  );
  expect(replace).not.toHaveBeenCalled();
});

it("shows the Platform Admin switch only to a Platform Admin", () => {
  expect(document.querySelector("[role=switch]")).not.toBeNull();
  renderForm(false);
  expect(document.querySelector("[role=switch]")).toBeNull();
});

it("creates an ordinary Player for a Player who isn't a Platform Admin", async () => {
  renderForm(false);
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: true });
  await create("Ada", "Van Dyke");

  expect(createPlayer).toHaveBeenCalledWith(
    expect.objectContaining({ platformAdmin: false }),
  );
  expect(replace).toHaveBeenCalledWith("/players/player-1");
});

it("points a Player who isn't a Platform Admin to the sign-in page when the email failed", async () => {
  renderForm(false);
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: false });
  await create("Ada", "Van Dyke");

  const alert = document.querySelector("[role=alert]")?.textContent;
  expect(alert).toContain(
    "Ada Van Dyke was created, but the sign-in email wasn't sent.",
  );
  expect(alert).toContain(
    "They can get one by entering their email on the sign-in page.",
  );
  expect(alert).not.toContain("sign-in link");
});

it("says the Player was created when only the sign-in email failed", async () => {
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: false });
  await create("Ada", "Van Dyke");

  expect(document.querySelector("[role=alert]")?.textContent).toContain(
    "Ada Van Dyke was created, but the sign-in email wasn't sent. You can create a sign-in link for them on their page.",
  );
  expect(document.querySelector("a")?.getAttribute("href")).toBe(
    "/players/player-1",
  );
  expect(document.querySelector("form")).toBeNull();
  expect(replace).not.toHaveBeenCalled();
});
