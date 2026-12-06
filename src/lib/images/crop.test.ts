import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCroppedBlob } from "./crop";

// Unit tests run in Node, so the browser's Image, canvas and object URLs are
// stand-ins that record what getCroppedBlob asked of them.
const OBJECT_URL = "blob:http://localhost/photo";
const file = new File(["png bytes"], "photo.png", { type: "image/png" });
const area = { x: 10.4, y: 20.6, width: 99.5, height: 50.4 };

let imageWillLoad: boolean;
let context: { drawImage: ReturnType<typeof vi.fn> } | null;
let exportedBlob: Blob | null;
let canvas: ReturnType<typeof fakeCanvas>;

function fakeCanvas() {
  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((callback: (blob: Blob | null) => void, _type: string) =>
      callback(exportedBlob),
    ),
  };
}
const loadedImages: FakeImage[] = [];
const createdTags: string[] = [];

class FakeImage {
  onload: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  src = "";
  constructor() {
    loadedImages.push(this);
    queueMicrotask(() =>
      imageWillLoad ? this.onload?.() : this.onerror?.("load failed"),
    );
  }
}

beforeEach(() => {
  imageWillLoad = true;
  context = { drawImage: vi.fn() };
  exportedBlob = new Blob(["cropped"], { type: "image/png" });
  canvas = fakeCanvas();
  loadedImages.length = 0;
  createdTags.length = 0;
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("document", {
    createElement: vi.fn((tag: string) => {
      createdTags.push(tag);
      return canvas;
    }),
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue(OBJECT_URL);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getCroppedBlob", () => {
  it("draws the crop area onto a canvas the crop's rounded size", async () => {
    await expect(getCroppedBlob(file, area)).resolves.toBe(exportedBlob);

    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
    expect(loadedImages[0].src).toBe(OBJECT_URL);
    expect(createdTags).toEqual(["canvas"]);
    expect(canvas.getContext).toHaveBeenCalledWith("2d");
    expect(canvas).toMatchObject({ width: 100, height: 50 });
    expect(context?.drawImage).toHaveBeenCalledWith(
      loadedImages[0],
      10.4,
      20.6,
      99.5,
      50.4,
      0,
      0,
      100,
      50,
    );
    expect(canvas.toBlob).toHaveBeenCalledWith(
      expect.any(Function),
      "image/png",
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });

  it("rejects when the image will not load, and frees the object URL", async () => {
    imageWillLoad = false;

    await expect(getCroppedBlob(file, area)).rejects.toBe("load failed");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });

  it("rejects without a 2d context", async () => {
    context = null;

    await expect(getCroppedBlob(file, area)).rejects.toThrow(
      new Error("Could not get canvas context"),
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });

  it("rejects when the canvas exports nothing", async () => {
    exportedBlob = null;

    await expect(getCroppedBlob(file, area)).rejects.toThrow(
      new Error("Canvas export failed"),
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
  });
});
