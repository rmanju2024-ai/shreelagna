export const SECTIONS = [
  { id: "received", label: "Received", meaning: "Families who showed interest in you", empty: "No pending interests right now" },
  { id: "sent", label: "Sent", meaning: "Interests you have sent, awaiting a reply", empty: "No pending interests sent" },
  { id: "accepted", label: "Accepted", meaning: "Mutual interest, ready to talk", empty: "No accepted interests yet" },
  { id: "viewed", label: "Who viewed you", meaning: "Recent visitors to your profile", empty: "No one has viewed you yet" },
  { id: "visited", label: "You viewed", meaning: "Profiles you recently opened", empty: "You have not viewed anyone yet" },
  { id: "history", label: "History", meaning: "Why it closed: expired, declined, or removed", empty: "No profiles" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Interest actions — shown first when any of these has profiles. */
export const INTEREST_LANE = ["received", "sent", "accepted"] as const satisfies readonly SectionId[];

/** Views / history — shown first only when the interest lane is empty. */
export const NOTICE_LANE = ["viewed", "visited", "history"] as const satisfies readonly SectionId[];

function rankLane(ids: readonly SectionId[], counts: Record<SectionId, number>) {
  const filled = ids.filter((id) => (counts[id] ?? 0) > 0);
  const empty = ids.filter((id) => (counts[id] ?? 0) <= 0);
  return [...filled, ...empty];
}

/** Put sections with data ahead inside each lane; prefer the interest lane when it has data. */
export function orderInterestSections(counts: Record<SectionId, number>): SectionId[] {
  const interest = rankLane(INTEREST_LANE, counts);
  const notice = rankLane(NOTICE_LANE, counts);
  const interestHasData = INTEREST_LANE.some((id) => (counts[id] ?? 0) > 0);
  return interestHasData ? [...interest, ...notice] : [...notice, ...interest];
}

export function pickDefaultInterestSection(
  counts: Record<SectionId, number>,
  preferred?: SectionId,
): SectionId {
  if (preferred && SECTIONS.some((item) => item.id === preferred)) return preferred;
  const ordered = orderInterestSections(counts);
  return ordered.find((id) => (counts[id] ?? 0) > 0) ?? ordered[0] ?? "received";
}

export function sectionMeta(id: SectionId) {
  return SECTIONS.find((item) => item.id === id) ?? SECTIONS[0];
}
