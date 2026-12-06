import { describe, expect, it } from "vitest";
import {
  BANNER_ASPECT_RATIO,
  BANNER_MEDIA_FIT,
  BANNER_STILL_SRC,
  BANNER_VIDEO_ATTRS,
  BANNER_VIDEO_SRC,
  bannerVideoMayLoad,
} from "./banner-video-policy";

describe("banner video policy — happy path", () => {
  it("loads the looping muted video with shared display attrs", () => {
    expect(bannerVideoMayLoad({})).toBe(true);
    expect(bannerVideoMayLoad({ enabled: true })).toBe(true);
    expect(BANNER_VIDEO_SRC).toBe("/banner.mp4");
    expect(BANNER_STILL_SRC).toBe("/graphics/home-banner-still.webp");
    expect(BANNER_ASPECT_RATIO).toBe("9 / 10");
    expect(BANNER_MEDIA_FIT).toEqual({
      objectFit: "cover",
      objectPosition: "center center",
    });
    expect(BANNER_VIDEO_ATTRS).toMatchObject({
      autoPlay: true,
      loop: true,
      muted: true,
      playsInline: true,
      preload: "auto",
      controls: false,
      className: "lotus-lake-video",
    });
  });
});

describe("banner video policy — unhappy path", () => {
  it("keeps the still when video is disabled", () => {
    expect(bannerVideoMayLoad({ enabled: false })).toBe(false);
  });

  it("keeps the still when the viewer prefers reduced motion", () => {
    expect(bannerVideoMayLoad({ prefersReducedMotion: true })).toBe(false);
  });

  it("keeps the still on narrow viewports", () => {
    expect(bannerVideoMayLoad({ narrowViewport: true })).toBe(false);
  });

  it("keeps the still when Save-Data is on", () => {
    expect(bannerVideoMayLoad({ saveData: true })).toBe(false);
  });

  it("blocks when any unhappy gate is open", () => {
    expect(
      bannerVideoMayLoad({
        enabled: true,
        prefersReducedMotion: false,
        narrowViewport: true,
        saveData: false,
      }),
    ).toBe(false);
  });
});
