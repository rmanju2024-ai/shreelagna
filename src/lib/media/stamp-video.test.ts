// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { stampVideoFile } from "./stamp-video";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("stampVideoFile", () => {
  it("returns the original file for non-videos", async () => {
    const file = new File(["x"], "clip.png", { type: "image/png" });
    await expect(stampVideoFile(file, "Rohan · MarriageConnect.in")).resolves.toBe(file);
  });

  it("returns the original file when MediaRecorder is unavailable", async () => {
    vi.stubGlobal("MediaRecorder", undefined);
    const file = new File([new Uint8Array([1, 2, 3])], "clip.mp4", { type: "video/mp4" });
    await expect(stampVideoFile(file, "Rohan · MarriageConnect.in")).resolves.toBe(file);
  });

  it("returns the original file when the label is empty", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "clip.mp4", { type: "video/mp4" });
    await expect(stampVideoFile(file, "   ")).resolves.toBe(file);
  });
});
