import { afterEach, describe, expect, it, vi } from "vitest";

import { passkeyOffer } from "./passkey-offer";

const SIGNED_IN_AT = new Date("2026-12-24T12:00:00Z");
const JUST_AFTER = new Date("2026-12-24T12:00:05Z");

function sessionOf({ impersonatedBy }: { impersonatedBy?: string | null }) {
  return {
    user: { id: "pat" },
    session: { id: "session-1", createdAt: SIGNED_IN_AT, impersonatedBy },
  };
}

const OWN_SESSION = sessionOf({ impersonatedBy: null });

describe("passkeyOffer", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(["google", "email"] as const)(
    "offers a passkey after signing in with %s",
    (method) => {
      expect(passkeyOffer(OWN_SESSION, method, JUST_AFTER)).toEqual({
        playerId: "pat",
        signInId: "session-1",
      });
    },
  );

  it("offers nothing after signing in with a passkey", () => {
    expect(passkeyOffer(OWN_SESSION, "passkey", JUST_AFTER)).toBeNull();
  });

  it("offers nothing when the way in is unknown", () => {
    expect(passkeyOffer(OWN_SESSION, null, JUST_AFTER)).toBeNull();
  });

  it("offers nothing signed out", () => {
    expect(passkeyOffer(null, "email", JUST_AFTER)).toBeNull();
  });

  it("offers nothing in an impersonated session", () => {
    const impersonated = sessionOf({ impersonatedBy: "admin" });

    expect(passkeyOffer(impersonated, "email", JUST_AFTER)).toBeNull();
  });

  it("offers a passkey until an hour after the sign-in", () => {
    expect(
      passkeyOffer(OWN_SESSION, "email", new Date("2026-12-24T12:59:59Z")),
    ).not.toBeNull();
    expect(
      passkeyOffer(OWN_SESSION, "email", new Date("2026-12-24T13:00:00Z")),
    ).toBeNull();
  });

  it("offers nothing on a local dev server", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(passkeyOffer(OWN_SESSION, "email", JUST_AFTER)).toBeNull();
  });

  it.each(["production", undefined])(
    "offers a passkey when NODE_ENV is %s",
    (nodeEnv) => {
      vi.stubEnv("NODE_ENV", nodeEnv);

      expect(passkeyOffer(OWN_SESSION, "email", JUST_AFTER)).toEqual({
        playerId: "pat",
        signInId: "session-1",
      });
    },
  );
});
