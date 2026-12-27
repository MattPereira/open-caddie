// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { required } from "@/lib/required";
import { typeInto } from "@/test/type-into";
import { NewClubForm } from "./new-club-form";

const { createClub, replace } = vi.hoisted(() => ({
  createClub: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("../../actions", () => ({ createClub }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  unstable_rethrow: () => {},
}));

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() => root?.render(<NewClubForm />));
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  createClub.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

const field = (name: string) =>
  required(
    document.querySelector<HTMLInputElement>(`input[name=${name}]`),
    name,
  );

const type = (name: string, value: string) => typeInto(field(name), value);

async function submit() {
  await act(async () => {
    required(document.querySelector("form"), "form").requestSubmit();
  });
}

it("fills the web address from the name and shows the link it makes", async () => {
  type("name", "Contra Costa Golf Club");

  expect(field("handle").value).toBe("contra-costa-golf-club");
  expect(document.body.textContent).toContain("/clubs/contra-costa-golf-club");
});

it("leaves a web address typed by hand alone when the name changes", async () => {
  type("name", "Contra Costa");
  type("handle", "ccgc");
  type("name", "Contra Costa Golf Club");

  expect(field("handle").value).toBe("ccgc");
});

it("creates the Club without a logo and opens its page", async () => {
  createClub.mockResolvedValue({ ok: true, id: 1 });
  type("name", "Mulligan Mafia");
  await submit();

  expect(createClub).toHaveBeenCalledWith({
    name: "Mulligan Mafia",
    handle: "mulligan-mafia",
    logo: "",
  });
  expect(replace).toHaveBeenCalledWith("/clubs/mulligan-mafia");
});

it("shows why the server refused and stays on the page", async () => {
  createClub.mockResolvedValue({ ok: false, error: "Address taken." });
  type("name", "Mulligan Mafia");
  await submit();

  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Address taken.",
  );
  expect(replace).not.toHaveBeenCalled();
});

it("says to try again when the request fails", async () => {
  createClub.mockRejectedValue(new Error("offline"));
  type("name", "Mulligan Mafia");
  await submit();

  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "We couldn't create your Club. Please try again.",
  );
});
