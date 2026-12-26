// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ImageUploadField } from "./image-upload-field";

const { imageCompression, upload } = vi.hoisted(() => ({
  imageCompression: vi.fn(),
  upload: vi.fn(),
}));

vi.mock("browser-image-compression", () => ({ default: imageCompression }));
vi.mock("@vercel/blob/client", () => ({ upload }));

const limits = {
  maxBytes: 1000,
  compression: { maxSizeMB: 0.9, maxWidthOrHeight: 2000 },
  fallbackCompression: { maxSizeMB: 0.5, maxWidthOrHeight: 1200 },
};

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  upload.mockResolvedValue({ url: "https://blob/uploaded.webp" });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  imageCompression.mockReset();
  upload.mockReset();
});

function blobOfSize(size: number) {
  return new Blob([new Uint8Array(size)], { type: "image/webp" });
}

async function pickFile(onChange = vi.fn()) {
  const container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  act(() =>
    root?.render(
      createElement(ImageUploadField, {
        value: null,
        onChange,
        pathPrefix: "photos/",
        uploadUrl: "/uploads",
        limits,
        skipCrop: true,
        variant: "freeform",
      }),
    ),
  );
  const input = container.querySelector("input[type=file]");
  if (!(input instanceof HTMLInputElement)) throw new Error("no file input");
  const file = new File([new Uint8Array(5000)], "photo.jpg", {
    type: "image/jpeg",
  });
  Object.defineProperty(input, "files", { value: [file] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  return { container, onChange };
}

it("compresses to the first limit and posts to the upload URL it is given", async () => {
  imageCompression.mockResolvedValue(blobOfSize(1000));

  const { onChange } = await pickFile();

  expect(imageCompression).toHaveBeenCalledOnce();
  expect(imageCompression.mock.calls[0][1]).toMatchObject({
    maxSizeMB: 0.9,
    maxWidthOrHeight: 2000,
  });
  expect(upload).toHaveBeenCalledWith(
    expect.stringMatching(/^photos\/image-\d+\.webp$/),
    expect.any(Blob),
    {
      access: "public",
      handleUploadUrl: "/uploads",
      contentType: "image/webp",
    },
  );
  expect(onChange).toHaveBeenCalledWith("https://blob/uploaded.webp");
});

it("retries at the fallback limit when the first pass is over the byte limit", async () => {
  imageCompression
    .mockResolvedValueOnce(blobOfSize(1001))
    .mockResolvedValueOnce(blobOfSize(1000));

  await pickFile();

  expect(imageCompression).toHaveBeenCalledTimes(2);
  expect(imageCompression.mock.calls[1][1]).toMatchObject({
    maxSizeMB: 0.5,
    maxWidthOrHeight: 1200,
  });
  expect(upload).toHaveBeenCalledOnce();
});

it("refuses an image still over the byte limit after the fallback", async () => {
  imageCompression.mockResolvedValue(blobOfSize(1001));

  const { container, onChange } = await pickFile();

  expect(upload).not.toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
  expect(container.textContent).toContain(
    "Image is still too large after compression (1001 B).",
  );
});
