import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/auth", () => ({ getSession: () => getSession() }));

process.env.DATABASE_URL ??= "postgres://unused@localhost/unused";

const { getSignedInPlayer } = await import("../server");

function signedIn(identity: Record<string, unknown>) {
  // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
  getSession.mockResolvedValue({ user: identity });
}

describe("The signed-in Player", () => {
  beforeEach(() => getSession.mockReset());

  it("is null when nobody is signed in", async () => {
    getSession.mockResolvedValue(null);
    expect(await getSignedInPlayer()).toBeNull();
  });

  it("is null when the session carries no Player", async () => {
    getSession.mockResolvedValue({});
    expect(await getSignedInPlayer()).toBeNull();
  });

  it("is null when the session carries no Player id", async () => {
    signedIn({ email: "a@example.com" });
    expect(await getSignedInPlayer()).toBeNull();
  });

  it("is the session's Player when signed in", async () => {
    signedIn({ id: "p1" });
    expect(await getSignedInPlayer()).toMatchObject({ id: "p1" });
  });

  it("carries only the Player id, never the session's stale claims", async () => {
    signedIn({
      id: "p1",
      firstName: "Stale",
      lastName: "Name",
      username: "stale",
      isPlatformAdmin: true,
    });
    expect(await getSignedInPlayer()).toEqual({ id: "p1" });
  });
});
