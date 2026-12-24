import { beforeEach, expect, it, vi } from "vitest";

import { signInWithEmail, signInWithGoogle, signOutAction } from "./actions";

const { sendSignInLink, googleSignInUrl, signOut, hasPlayerWithEmail } =
  vi.hoisted(() => ({
    sendSignInLink: vi.fn(),
    googleSignInUrl: vi.fn(),
    signOut: vi.fn(),
    hasPlayerWithEmail: vi.fn(),
  }));
vi.mock("@/auth", () => ({ sendSignInLink, googleSignInUrl, signOut }));
vi.mock("@/modules/players/server", () => ({ hasPlayerWithEmail }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect to ${url}`);
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

it("emails a sign-in link that returns to the requested page", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);

  expect(await signInWithEmail(" Rory@Example.com ", "/matches/5")).toEqual({
    ok: true,
  });
  expect(sendSignInLink).toHaveBeenCalledExactlyOnceWith("rory@example.com", {
    returnTo: "/matches/5",
    onFailure: "/login?callbackUrl=%2Fmatches%2F5",
  });
});

it("emails nothing to an address with no Player", async () => {
  hasPlayerWithEmail.mockResolvedValue(false);

  expect(await signInWithEmail("nobody@example.com", "/matches/5")).toEqual({
    ok: false,
    error:
      "No account found for this email. Check the spelling, or try another email.",
  });
  expect(sendSignInLink).not.toHaveBeenCalled();
});

it("sends the Player to Google, to return to the requested page", async () => {
  googleSignInUrl.mockResolvedValue("https://accounts.google.test/auth");

  await expect(signInWithGoogle("/matches/5")).rejects.toThrow(
    "redirect to https://accounts.google.test/auth",
  );
  expect(googleSignInUrl).toHaveBeenCalledExactlyOnceWith({
    returnTo: "/matches/5",
    onFailure: "/login?callbackUrl=%2Fmatches%2F5",
  });
});

it("signs out to the sign-in page", async () => {
  await expect(signOutAction()).rejects.toThrow("redirect to /login");
  expect(signOut).toHaveBeenCalledOnce();
});
