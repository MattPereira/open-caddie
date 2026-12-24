import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const getSession = vi.fn();
vi.mock("@/auth", () => ({ getSession: () => getSession() }));

process.env.DATABASE_URL ??= "postgres://unused@localhost/unused";

const { authedAction, authedFormAction } = await import("../server");

function signedIn(identity: Record<string, unknown>) {
  // oxlint-disable-next-line local/player-domain-term -- Better Auth session shape
  getSession.mockResolvedValue({ user: identity });
}

const RenameSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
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
    getSession.mockReset();
    handler.mockClear();
  });

  it("refuses when nobody is signed in, without running the handler", async () => {
    getSession.mockResolvedValue(null);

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

  it("awaits an async handler", async () => {
    signedIn({ id: "p1" });
    const remove = authedAction(
      z.number().int().positive(),
      async (actor, id) =>
        Promise.resolve({ ok: true as const, removed: id, by: actor.id }),
    );

    expect(await remove(7)).toEqual({ ok: true, removed: 7, by: "p1" });
  });

  describe("with a refuse option", () => {
    const refuse = vi.fn(
      ({ reason, error }: { reason: string; error: string }) => ({
        outcome: "rejected" as const,
        reason,
        error,
      }),
    );
    const shaped = authedAction(RenameSchema, handler, { refuse });

    beforeEach(() => {
      refuse.mockClear();
    });

    it("shapes a signed-out refusal", async () => {
      getSession.mockResolvedValue(null);

      expect(await shaped({ name: "Ace" })).toEqual({
        outcome: "rejected",
        reason: "signed-out",
        error: "You must be signed in.",
      });
      expect(handler).not.toHaveBeenCalled();
    });

    it("shapes an invalid-input refusal with the first issue", async () => {
      signedIn({ id: "p1" });

      expect(await shaped({ name: "" })).toEqual({
        outcome: "rejected",
        reason: "invalid-input",
        error: "Name is required.",
      });
      expect(handler).not.toHaveBeenCalled();
    });

    it("leaves the handler's result alone", async () => {
      signedIn({ id: "p1" });

      expect(await shaped({ name: "Ace" })).toEqual({
        ok: true,
        actorId: "p1",
        name: "Ace",
      });
      expect(refuse).not.toHaveBeenCalled();
    });
  });
});

type UploadState = {
  error: string | null;
  actorId?: string;
  eventId?: number;
  note?: FormDataEntryValue | null;
};

describe("An authed form action", () => {
  const formHandler = vi.fn(
    (
      actor: { id: string },
      eventId: number,
      formData: FormData,
    ): UploadState => ({
      error: null,
      actorId: actor.id,
      eventId,
      note: formData.get("note"),
    }),
  );
  const upload = authedFormAction(z.number().int().positive(), formHandler, {
    refuse: ({ error }) => ({ error }),
  });
  const form = () => {
    const data = new FormData();
    data.set("note", "front nine");
    return data;
  };

  beforeEach(() => {
    getSession.mockReset();
    formHandler.mockClear();
  });

  it("hands the handler the session's Player, the parsed bound id and the form", async () => {
    signedIn({ id: "p1" });

    expect(await upload(7, { error: null }, form())).toEqual({
      error: null,
      actorId: "p1",
      eventId: 7,
      note: "front nine",
    });
  });

  it("refuses when nobody is signed in, without running the handler", async () => {
    getSession.mockResolvedValue(null);

    expect(await upload(7, { error: null }, form())).toEqual({
      error: "You must be signed in.",
    });
    expect(formHandler).not.toHaveBeenCalled();
  });

  it("refuses a bound id that doesn't parse", async () => {
    signedIn({ id: "p1" });

    expect(await upload(-1, { error: null }, form())).toEqual({
      error: expect.stringMatching(/>0|positive/),
    });
    expect(formHandler).not.toHaveBeenCalled();
  });

  it("refuses as { ok: false, error } without a refuse option", async () => {
    getSession.mockResolvedValue(null);
    const bare = authedFormAction(z.number(), formHandler);

    expect(await bare(7, { error: null }, form())).toEqual({
      ok: false,
      error: "You must be signed in.",
    });
  });
});
