import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const auth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => auth() }));

// Never connected to: authedAction reads only the session.
process.env.DATABASE_URL ??= "postgres://unused@localhost/unused";

const { authedAction } = await import("../server");

function signedIn(identity: Record<string, unknown>) {
  // oxlint-disable-next-line local/player-domain-term -- Auth.js session shape
  auth.mockResolvedValue({ user: identity });
}

const RenameSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  playerId: z.string().optional(),
});

describe("An authed action", () => {
  const handler = vi.fn(
    (actor: { id: string }, input: z.output<typeof RenameSchema>) => ({
      ok: true as const,
      actorId: actor.id,
      name: input.name,
    }),
  );
  const rename = authedAction(RenameSchema, handler);

  beforeEach(() => {
    auth.mockReset();
    handler.mockClear();
  });

  it("refuses when nobody is signed in, without running the handler", async () => {
    auth.mockResolvedValue(null);

    expect(await rename({ name: "Ace" })).toEqual({
      ok: false,
      error: "You must be signed in.",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("refuses when the session carries no Player id", async () => {
    signedIn({ email: "a@example.com" });

    expect(await rename({ name: "Ace" })).toEqual({
      ok: false,
      error: "You must be signed in.",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns the first issue when the input doesn't parse", async () => {
    signedIn({ id: "p1" });

    expect(await rename({ name: "  " })).toEqual({
      ok: false,
      error: "Name is required.",
    });
    expect(handler).not.toHaveBeenCalled();
  });

  it("hands the handler the session's Player and the parsed input", async () => {
    signedIn({ id: "p1" });

    expect(await rename({ name: "  Ace  " })).toEqual({
      ok: true,
      actorId: "p1",
      name: "Ace",
    });
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p1" }),
      { name: "Ace" },
    );
  });

  it("takes the acting Player from the session, never from the input", async () => {
    signedIn({ id: "p1" });

    const result = await rename({ name: "Ace", playerId: "p2" });

    expect(result).toMatchObject({ actorId: "p1" });
  });

  it("awaits an async handler", async () => {
    signedIn({ id: "p1" });
    const remove = authedAction(
      z.number().int().positive(),
      async (actor, id) =>
        Promise.resolve({ ok: true as const, removed: id, by: actor.id }),
    );

    expect(await remove(7)).toEqual({ ok: true, removed: 7, by: "p1" });
  });
});
