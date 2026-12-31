import { beforeEach, describe, expect, it, vi } from "vitest";

import { continueFromEmailLink } from "@/modules/availability/server";
import { continueToAvailability } from "./actions";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/modules/availability/server", () => ({
  continueFromEmailLink: vi.fn(),
}));

const LINK = { request: "1", token: "abc" };
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

describe("continueToAvailability", () => {
  beforeEach(() => {
    vi.mocked(continueFromEmailLink).mockReset();
  });

  it("opens the page the link leads to", async () => {
    vi.mocked(continueFromEmailLink).mockResolvedValue("/somewhere");

    await expect(continueToAvailability(LINK)).rejects.toMatchObject({
      digest: expect.stringContaining(";/somewhere;"),
    });
    expect(continueFromEmailLink).toHaveBeenCalledWith(
      LINK,
      expect.any(Headers),
    );
  });

  it("isn't found when the link leads nowhere", async () => {
    vi.mocked(continueFromEmailLink).mockResolvedValue(null);

    await expect(continueToAvailability(LINK)).rejects.toMatchObject({
      digest: NOT_FOUND,
    });
  });

  it.each([
    { ...LINK, token: { nested: "abc" } },
    { ...LINK, request: 1 },
    undefined,
  ])("isn't found when called with %j", async (input) => {
    await expect(
      continueToAvailability(input as unknown as typeof LINK),
    ).rejects.toMatchObject({ digest: NOT_FOUND });
    expect(continueFromEmailLink).not.toHaveBeenCalled();
  });
});
