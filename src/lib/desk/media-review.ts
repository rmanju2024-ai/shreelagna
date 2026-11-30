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

const MEMBER_HOLD_REASON: Record<string, string> = {
  blur: "The photograph is not clear enough to publish.",
  wrong_person: "The photograph does not show the person named on the profile.",
  inappropriate: "The photograph is not suitable for a family listing.",
  duplicate: "This photograph is already on the profile.",
  hold_intro: "The video or voice note cannot be published yet.",
  other: "The latest media could not be published.",
};

export function memberHoldSentence(reason: string | null | undefined, onHold: boolean): string {
  const why = MEMBER_HOLD_REASON[reason ?? ""] ?? "The latest photograph could not be published.";
  if (onHold) {
    return `Your listing is on hold. ${why} Add a clear photograph of the person on this profile to go live again.`;
  }
  return `${why} The rest of the profile stays visible. Please replace that file.`;
}

export const MEMBER_UPLOAD_STATUS = "pending" as const;
