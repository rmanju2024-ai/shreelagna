export const MAX_PROFILES_PER_ACCOUNT = 3;
export const MAX_PHOTOS_PER_PROFILE = 2;
export const MAX_INTRO_SECONDS = 180;
/** Introduction video. A still photo is already 4–5 MB, so 90 seconds is the cap. */
export const MAX_INTRO_VIDEO_SECONDS = 90;
export const MAX_INTRO_VIDEO_BYTES = 100 * 1024 * 1024;

export function canAddProfile(existingCount: number): boolean {
  return existingCount < MAX_PROFILES_PER_ACCOUNT;
}

export function canAddPhoto(existingPhotoCount: number): boolean {
  return existingPhotoCount < MAX_PHOTOS_PER_PROFILE;
}

export function introDurationAllowed(seconds: number): boolean {
  return seconds > 0 && seconds <= MAX_INTRO_SECONDS;
}

export type IntroFlags = { about?: boolean; video: boolean; audio: boolean };

export type IntroShown = "about" | "video" | "audio";

/** Words, video, and voice may all be kept. */
export function canAddIntro(
  _kind: "video" | "audio",
  _existing?: IntroFlags,
): boolean {
  return true;
}

export function canWriteAbout(_existing?: { video: boolean; audio: boolean }): boolean {
  return true;
}

export function resolveIntroShown(
  shown: unknown,
  hasAbout: boolean,
  hasVideo: boolean,
  hasAudio: boolean,
): IntroShown | null {
  const want = shown === "about" || shown === "video" || shown === "audio" ? shown : null;
  if (want === "about" && hasAbout) return "about";
  if (want === "video" && hasVideo) return "video";
  if (want === "audio" && hasAudio) return "audio";
  if (hasAbout) return "about";
  if (hasVideo) return "video";
  if (hasAudio) return "audio";
  return null;
}
