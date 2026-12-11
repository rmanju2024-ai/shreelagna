export const SECTIONS = [
  {
    id: "received",
    label: "Received",
    meaning: "New interest from families who would like to know you better.",
    emptyTitle: "No interests waiting",
    emptyLead: "When someone sends interest, it will arrive here for a calm accept or decline.",
  },
  {
    id: "sent",
    label: "Sent",
    meaning: "Interest you have shared — waiting for their family’s reply.",
    emptyTitle: "Nothing sent yet",
    emptyLead: "When you send interest from Discover, those profiles will wait here for a reply.",
  },
  {
    id: "accepted",
    label: "Accepted",
    meaning: "Mutual interest — you may continue the conversation in Chats.",
    emptyTitle: "No matches accepted yet",
    emptyLead: "Once both families accept, the connection will appear here, ready for chat.",
  },
  {
    id: "viewed",
    label: "Who viewed you",
    meaning: "Families who recently opened your profile.",
    emptyTitle: "No visitors yet",
    emptyLead: "When someone views your profile, you will see them quietly listed here.",
  },
  {
    id: "visited",
    label: "You viewed",
    meaning: "Profiles you have opened recently.",
    emptyTitle: "No recent views",
    emptyLead: "Profiles you open in Discover will collect here so you can return with ease.",
  },
  {
    id: "history",
    label: "History",
    meaning: "Closed interest — declined or removed.",
    emptyTitle: "History is clear",
    emptyLead: "Declined or removed interests will keep a short record here. Expired stays in Received or Sent.",
  },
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
