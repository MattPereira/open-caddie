import { beforeEach, expect, it, vi } from "vitest";

import { stopViewing } from "./actions";
import { viewAsPlayer } from "./players/actions";

const { getSession, startViewingAsPlayer, stopViewingAsPlayer } = vi.hoisted(
  () => ({
    getSession: vi.fn(),
    startViewingAsPlayer: vi.fn(),
    stopViewingAsPlayer: vi.fn(),
  }),
);
vi.mock("@/auth", () => ({
  getSession,
  startViewingAsPlayer,
  stopViewingAsPlayer,
}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
  getSession.mockResolvedValue({ user: { id: "signed-in" } });
});

it("opens the home page as the Player", async () => {
  startViewingAsPlayer.mockResolvedValue({ ok: true });

  await expect(viewAsPlayer("p1")).rejects.toThrow("redirect to /");
  expect(startViewingAsPlayer).toHaveBeenCalledExactlyOnceWith("p1");
});

it("hands back a refusal to view as the Player", async () => {
  const refused = { ok: false, error: "Player not found." };
  startViewingAsPlayer.mockResolvedValue(refused);

  expect(await viewAsPlayer("p1")).toEqual(refused);
});

it("stops, back on the page of the Player who was viewed", async () => {
  stopViewingAsPlayer.mockResolvedValue({ signedIn: true });

  await expect(stopViewing("p1")).rejects.toThrow("redirect to /players/p1");
});

it("stops only to a Player's page, whatever id the browser sends", async () => {
  stopViewingAsPlayer.mockResolvedValue({ signedIn: true });

  await expect(stopViewing("../login?a=b")).rejects.toThrow(
    "redirect to /players/..%2Flogin%3Fa%3Db",
  );
});

it("goes to sign-in when there is no own session to go back to", async () => {
  stopViewingAsPlayer.mockResolvedValue({ signedIn: false });

  await expect(stopViewing("p1")).rejects.toThrow("redirect to /login");
});

it("goes to sign-in when the hour ran out before Stop", async () => {
  getSession.mockResolvedValue(null);

  await expect(stopViewing("p1")).rejects.toThrow("redirect to /login");
  expect(stopViewingAsPlayer).not.toHaveBeenCalled();
});
