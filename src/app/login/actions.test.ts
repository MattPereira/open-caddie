import { beforeEach, expect, it, vi } from "vitest";

import { signInWithEmail, signInWithGoogle } from "./actions";

const { signIn, hasPlayerWithEmail } = vi.hoisted(() => ({
  signIn: vi.fn(),
  hasPlayerWithEmail: vi.fn(),
}));
vi.mock("@/auth", () => ({ signIn, signOut: vi.fn() }));
vi.mock("@/modules/players/server", () => ({ hasPlayerWithEmail }));

beforeEach(() => {
  vi.clearAllMocks();
});

it("emails a sign-in link that returns to the requested page", async () => {
  hasPlayerWithEmail.mockResolvedValue(true);

  expect(await signInWithEmail(" Rory@Example.com ", "/matches/5")).toEqual({
    ok: true,
  });
  expect(signIn).toHaveBeenCalledExactlyOnceWith("resend", {
    email: "rory@example.com",
    redirect: false,
    redirectTo: "/matches/5",
  });
});

it("emails nothing to an address with no Player", async () => {
  hasPlayerWithEmail.mockResolvedValue(false);

  expect(await signInWithEmail("nobody@example.com", "/matches/5")).toEqual({
    ok: false,
    error:
      "No account found for this email. Check the spelling, or try another email.",
  });
  expect(signIn).not.toHaveBeenCalled();
});

it("returns to the requested page after signing in with Google", async () => {
  await signInWithGoogle("/matches/5");

  expect(signIn).toHaveBeenCalledExactlyOnceWith("google", {
    redirectTo: "/matches/5",
  });
});
