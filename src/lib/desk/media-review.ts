export const MEDIA_REJECT_REASONS = [
  { id: "blur", label: "Blurry" },
  { id: "wrong_person", label: "Wrong person" },
  { id: "inappropriate", label: "Inappropriate" },
  { id: "duplicate", label: "Duplicate" },
  { id: "hold_intro", label: "Hold intro (video/voice)" },
  { id: "other", label: "Other" },
] as const;

export type MediaRejectReason = (typeof MEDIA_REJECT_REASONS)[number]["id"];

export function parseMediaRejectReason(raw: unknown): MediaRejectReason | null {
  const value = String(raw ?? "").trim();
  return MEDIA_REJECT_REASONS.some((item) => item.id === value) ? (value as MediaRejectReason) : null;
}

export function mediaRejectLabel(id: string | null | undefined): string {
  return MEDIA_REJECT_REASONS.find((item) => item.id === id)?.label ?? "Needs a look";
}

const MEMBER_HOLD_ASK: Record<string, string> = {
  blur: "Please add a clearer photograph.",
  wrong_person: "Please add the correct photograph.",
  inappropriate: "Please add a suitable photograph.",
  duplicate: "Please replace the repeated photograph.",
  hold_intro: "Please replace the video or voice note.",
  other: "Please add a clear photograph.",
};

export function memberHoldGuide(
  reason: string | null | undefined,
  kind: string | null | undefined,
  onHold: boolean,
): { text: string; section: "album" | "about" } {
  const intro = reason === "hold_intro" || kind === "video" || kind === "audio";
  const because: Record<string, string> = {
    blur: "it is not clear",
    wrong_person: "it does not show the right person",
    inappropriate: "it is not suitable",
    duplicate: "it repeats another photograph",
    other: "it needs a clearer one",
  };
  if (intro) {
    return {
      text: onHold
        ? "Your video or voice note was not accepted. The profile is on hold. Upload another, or write About."
        : "Your video or voice note was not accepted. Upload another, or write About.",
      section: "about",
    };
  }
  const why = because[reason ?? ""] ?? "it was not accepted";
  return {
    text: onHold
      ? `Your photograph was not accepted because ${why}. The profile is on hold. Upload a new photograph.`
      : `Your photograph was not accepted because ${why}. Upload a new photograph.`,
    section: "album",
  };
}

export function memberHoldSentence(reason: string | null | undefined, onHold: boolean): string {
  const ask = MEMBER_HOLD_ASK[reason ?? ""] ?? "Please review the latest update.";
  return onHold ? `Your profile is on hold. ${ask}` : ask;
}

export const MEMBER_UPLOAD_STATUS = "pending" as const;
