/** Shared banner assets and playback rules for home, login, and profile create. */

export const BANNER_VIDEO_SRC = "/banner.mp4";
export const BANNER_STILL_SRC = "/graphics/home-banner-still.webp";
export const BANNER_REDUCED_MOTION_MQ = "(prefers-reduced-motion: reduce)";

/** Lake frame used by home, login, and profile create. */
export const BANNER_ASPECT_RATIO = "9 / 10";

/** Still + video fill the lake the same way on every surface. */
export const BANNER_MEDIA_FIT = {
  objectFit: "cover" as const,
  objectPosition: "center center" as const,
};

export const BANNER_VIDEO_ATTRS = {
  autoPlay: true,
  loop: true,
  muted: true,
  playsInline: true,
  preload: "auto" as const,
  controls: false,
  className: "lotus-lake-video",
};

export function bannerVideoMayLoad(opts: {
  enabled?: boolean;
  prefersReducedMotion?: boolean;
  saveData?: boolean;
}): boolean {
  return (
    opts.enabled !== false &&
    !opts.prefersReducedMotion &&
    !opts.saveData
  );
}
