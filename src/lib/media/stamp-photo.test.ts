// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { stampPhotoFile } from "./stamp-photo";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("stampPhotoFile", () => {
  it("returns the original file when createImageBitmap is unavailable", async () => {
    vi.stubGlobal("createImageBitmap", undefined);
    const file = new File([new Uint8Array([1, 2, 3])], "face.png", { type: "image/png" });
    await expect(stampPhotoFile(file, "Rohan · MarriageConnect.in")).resolves.toBe(file);
  });

  it("returns the original file for non-images", async () => {
    const file = new File(["hello"], "note.txt", { type: "text/plain" });
    await expect(stampPhotoFile(file, "Rohan · MarriageConnect.in")).resolves.toBe(file);
  });

  it("burns the label into a JPEG when canvas stamping succeeds", async () => {
    const close = vi.fn();
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn(async () => ({ width: 200, height: 240, close })),
    );

    const canvas = document.createElement("canvas");
    const ctx = {
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      strokeText: vi.fn(),
      fillText: vi.fn(),
      font: "",
      textAlign: "start",
      textBaseline: "alphabetic",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      shadowColor: "",
      shadowBlur: 0,
    };
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      if (tag === "canvas") {
        Object.assign(canvas, {
          width: 0,
          height: 0,
          getContext: () => ctx,
          toBlob: (cb: BlobCallback) => cb(new Blob(["jpeg"], { type: "image/jpeg" })),
        });
        return canvas;
      }
      return document.createElementNS("http://www.w3.org/1999/xhtml", tag);
    });

    const file = new File([new Uint8Array([9, 9, 9])], "face.png", { type: "image/png" });
    const stamped = await stampPhotoFile(file, "Krishna · MarriageConnect.in");

    expect(stamped).not.toBe(file);
    expect(stamped.type).toBe("image/jpeg");
    expect(stamped.name).toBe("face.jpg");
    expect(ctx.strokeText).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });
});
