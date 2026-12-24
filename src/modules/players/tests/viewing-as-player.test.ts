import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/auth", () => ({ getSession: () => getSession() }));

process.env.DATABASE_URL ??= "postgres://unused@localhost/unused";

const { isViewingAsPlayer } = await import("../server");

describe("Whether a Platform Admin is viewing the app as the Player", () => {
  beforeEach(() => getSession.mockReset());

  it.each([
    { session: null, viewing: false },
    { session: { session: { impersonatedBy: null } }, viewing: false },
    { session: { session: { impersonatedBy: "admin-1" } }, viewing: true },
  ])("is $viewing for $session", async ({ session, viewing }) => {
    getSession.mockResolvedValue(session);
    expect(await isViewingAsPlayer()).toBe(viewing);
  });
});
