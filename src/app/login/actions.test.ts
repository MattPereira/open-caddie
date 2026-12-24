import { beforeEach, expect, it, vi } from "vitest";

import {
  signInWithEmail,
  signInWithEmailCode,
  signInWithGoogle,
  signOutAction,
} from "./actions";

const {
  sendSignInLink,
  signInWithCode,
  googleSignInUrl,
  signOut,
  hasPlayerWithEmail,
} = vi.hoisted(() => ({
  sendSignInLink: vi.fn(),
  signInWithCode: vi.fn(),
  googleSignInUrl: vi.fn(),
  signOut: vi.fn(),
  hasPlayerWithEmail: vi.fn(),
}));
vi.mock("@/auth", () => ({
  sendSignInLink,
  signInWithCode,
  googleSignInUrl,
  signOut,
}));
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
  sendSignInLink.mockResolvedValue({ ok: true });

  expect(await signInWithEmail(" Rory@Example.com ", "/matches/5")).toEqual({
    ok: true,
  });
  expect(sendSignInLink).toHaveBeenCalledExactlyOnceWith("rory@example.com", {
    returnTo: "/matches/5",
    onFailure: "/login?callbackUrl=%2Fmatches%2F5",
  });
});

it("hands back the refusal of one email too many", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);
  const refused = { ok: false, error: "Too many tries." };
  sendSignInLink.mockResolvedValue(refused);

  expect(await signInWithEmail("rory@example.com", "/matches/5")).toEqual(
    refused,
  );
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

it("signs in with an emailed code and returns to the requested page", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);
  signInWithCode.mockResolvedValue({ ok: true });

  await expect(
    signInWithEmailCode(" Rory@Example.com ", "123456", "/matches/5"),
  ).rejects.toThrow("redirect to /matches/5");
  expect(signInWithCode).toHaveBeenCalledExactlyOnceWith(
    "rory@example.com",
    "123456",
  );
});

it("returns only to a page of this app after a code sign-in", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);
  signInWithCode.mockResolvedValue({ ok: true });

  await expect(
    signInWithEmailCode("rory@example.com", "123456", "https://evil.test/"),
  ).rejects.toThrow("redirect to /");
});

it("refuses a code for an address with no Player without trying it", async () => {
  hasPlayerWithEmail.mockResolvedValue(false);

  expect(
    await signInWithEmailCode("stranger@example.com", "123456", "/matches/5"),
  ).toEqual({
    ok: false,
    error:
      "No account found for this email. Check the spelling, or try another email.",
  });
  expect(hasPlayerWithEmail).toHaveBeenCalledExactlyOnceWith(
    "stranger@example.com",
  );
  expect(signInWithCode).not.toHaveBeenCalled();
});

it("hands back a refused code's message without redirecting", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);
  const refused = { ok: false, error: "That code has expired." };
  signInWithCode.mockResolvedValue(refused);

  expect(
    await signInWithEmailCode("rory@example.com", "123456", "/matches/5"),
  ).toEqual(refused);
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
