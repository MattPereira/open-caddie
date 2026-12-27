// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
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
  act(() => root?.render(<NewPlayerForm />));
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  createPlayer.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

async function type(name: string, value: string) {
  const input = required(
    document.querySelector<HTMLInputElement>(`input[name=${name}]`),
    name,
  );
  const setValue = required(
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set,
    "value setter",
  );
  await act(async () => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function createAda() {
  await type("email", "ada@example.com");
  await type("firstName", "Ada");
  await type("lastName", "Van Dyke");
  await act(async () => {
    required(document.querySelector("form"), "form").requestSubmit();
  });
}

it("creates a Player without a photo and opens their page", async () => {
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: true });
  await createAda();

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

it("says the Player was created when only the sign-in email failed", async () => {
  createPlayer.mockResolvedValue({ ok: true, id: "player-1", emailed: false });
  await createAda();

  expect(document.querySelector("[role=alert]")?.textContent).toContain(
    "Ada Van Dyke was created, but the sign-in email wasn't sent.",
  );
  expect(document.querySelector("a")?.getAttribute("href")).toBe(
    "/players/player-1",
  );
  expect(document.querySelector("form")).toBeNull();
  expect(replace).not.toHaveBeenCalled();
});
