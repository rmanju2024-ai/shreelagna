export const INTRO_LANES = ["words", "video", "voice"] as const;
export type IntroLane = (typeof INTRO_LANES)[number];

export const INTRO_LANE_MIN = 1;
export const INTRO_LANE_MAX = 2;

export function isIntroLane(value: unknown): value is IntroLane {
  return value === "words" || value === "video" || value === "voice";
}

export function parseIntroLanes(raw: unknown): IntroLane[] {
  const parts = Array.isArray(raw)
    ? raw
    : String(raw ?? "")
        .split(/[+,]/)
        .map((part) => part.trim());
  const seen = new Set<IntroLane>();
  const out: IntroLane[] = [];
  for (const part of parts) {
    const lane = part === "about" || part === "words" ? "words" : part === "audio" ? "voice" : part;
    if (!isIntroLane(lane) || seen.has(lane)) continue;
    seen.add(lane);
    out.push(lane);
    if (out.length >= INTRO_LANE_MAX) break;
  }
  return out;
}

export function serializeIntroLanes(lanes: readonly IntroLane[]): string {
  return parseIntroLanes(lanes).join(",");
}

export function introLanesValid(lanes: readonly IntroLane[]): boolean {
  const n = parseIntroLanes(lanes).length;
  return n >= INTRO_LANE_MIN && n <= INTRO_LANE_MAX;
}

/** Toggle a lane. Adding a third is ignored so the member must drop one first. */
export function toggleIntroLane(lanes: readonly IntroLane[], lane: IntroLane): IntroLane[] {
  const current = parseIntroLanes(lanes);
  if (current.includes(lane)) return current.filter((item) => item !== lane);
  if (current.length >= INTRO_LANE_MAX) return current;
  return [...current, lane];
}

export function introLaneFull(lanes: readonly IntroLane[]): boolean {
  return parseIntroLanes(lanes).length >= INTRO_LANE_MAX;
}

export function inferIntroLanes(input: {
  hasWords?: boolean;
  hasVideo?: boolean;
  hasAudio?: boolean;
  stored?: unknown;
}): IntroLane[] {
  const stored = parseIntroLanes(input.stored);
  if (introLanesValid(stored)) return stored;
  const filled: IntroLane[] = [];
  if (input.hasWords) filled.push("words");
  if (input.hasVideo) filled.push("video");
  if (input.hasAudio) filled.push("voice");
  return parseIntroLanes(filled);
}

export function introLanesReady(
  lanes: readonly IntroLane[],
  filled: { wordsOk?: boolean; videoOk?: boolean; voiceOk?: boolean },
): { ready: boolean; reason: string | null } {
  const chosen = parseIntroLanes(lanes);
  if (!introLanesValid(chosen)) {
    return { ready: false, reason: "Choose one or two ways to introduce, then confirm." };
  }
  if (chosen.includes("words") && !filled.wordsOk) {
    return { ready: false, reason: "Write the introduction in words before continuing." };
  }
  if (chosen.includes("video") && !filled.videoOk) {
    return { ready: false, reason: "Add the introduction video before continuing." };
  }
  if (chosen.includes("voice") && !filled.voiceOk) {
    return { ready: false, reason: "Add the introduction voice note before continuing." };
  }
  return { ready: true, reason: null };
}

export function introStorageKey(profileId: string): string {
  return `mc-intro-lanes:${profileId}`;
}

export function readStoredIntroLanes(profileId: string): IntroLane[] {
  if (!profileId || typeof window === "undefined") return [];
  try {
    return parseIntroLanes(window.sessionStorage.getItem(introStorageKey(profileId)));
  } catch {
    return [];
  }
}

export function writeStoredIntroLanes(profileId: string, lanes: readonly IntroLane[]): void {
  if (!profileId || typeof window === "undefined") return;
  try {
    const clean = parseIntroLanes(lanes);
    const key = introStorageKey(profileId);
    if (!introLanesValid(clean)) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, serializeIntroLanes(clean));
  } catch {
    /* private mode */
  }
}
