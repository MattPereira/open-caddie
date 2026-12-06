import { del } from "@vercel/blob";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isVercelBlobUrl, safeDeleteBlob } from "./blob";

vi.mock("@vercel/blob", () => ({ del: vi.fn() }));

const BLOB_URL = "https://abc123.public.blob.vercel-storage.com/avatars/a.png";

describe("isVercelBlobUrl", () => {
  it("accepts a public Vercel Blob URL", () => {
    expect(isVercelBlobUrl(BLOB_URL)).toBe(true);
  });

  it.each([
    null,
    undefined,
    "",
    "not a url",
    "https://example.com/a.png",
    "https://public.blob.vercel-storage.com.evil.com/a.png",
  ])("refuses %j", (url) => {
    expect(isVercelBlobUrl(url)).toBe(false);
  });
});

describe("safeDeleteBlob", () => {
  let error: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.mocked(del).mockReset();
    error = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    error.mockRestore();
  });

  it("deletes a Vercel Blob", async () => {
    await expect(safeDeleteBlob(BLOB_URL)).resolves.toBe(true);

    expect(del).toHaveBeenCalledWith(BLOB_URL);
  });

  it.each([null, "https://example.com/a.png"])(
    "leaves %j alone and reports success",
    async (url) => {
      await expect(safeDeleteBlob(url)).resolves.toBe(true);

      expect(del).not.toHaveBeenCalled();
    },
  );

  it("reports a failed delete instead of throwing", async () => {
    const failure = new Error("blob store down");
    vi.mocked(del).mockRejectedValueOnce(failure);

    await expect(safeDeleteBlob(BLOB_URL)).resolves.toBe(false);

    expect(error).toHaveBeenCalledWith("safeDeleteBlob failed", {
      url: BLOB_URL,
      error: failure,
    });
  });
});
