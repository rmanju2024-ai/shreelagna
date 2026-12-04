export const ACCOUNT_GROUPS = [
  {
    id: "journey",
    title: "My journey",
    kicker: "Your story",
    mark: "About",
    items: [
      { href: "/app", title: "My profile", mark: "Name", text: "Your story, media and completeness." },
      { href: "/app/shortlist", title: "Shortlist", mark: "Partner", text: "Profiles you wish to revisit. They are alerted when you shortlist them." },
      { href: "/app/blocked", title: "Blocked profiles", mark: "Safety", text: "Members you blocked. Unblock any time." },
    ],
  },
  {
    id: "privacy",
    title: "Privacy & safety",
    kicker: "Kept private",
    mark: "Health",
    items: [
      { href: "/app/settings", title: "Privacy controls", mark: "Living", text: "Photos, details, contact release and alerts." },
      { href: "/app/safety", title: "Safety centre", mark: "Family", text: "Reports, blocks and practical help." },
      { href: "/app/verification", title: "Verification", mark: "Identity", text: "Optional identity check for name, age and date of birth. Documents are deleted after review." },
    ],
  },
  {
    id: "membership",
    title: "Membership & help",
    kicker: "Staff support",
    mark: "Work",
    items: [
      { href: "/app/plans", title: "Membership", mark: "Income", text: "Your plan, access and future upgrades." },
      { href: "/contact", title: "Help & support", mark: "Contact", text: "Write to staff." },
      { href: "/about?tab=requests", title: "Your requests", mark: "Contact", text: "Status and outcome of notes you sent." },
    ],
  },
  {
    id: "closing",
    title: "This profile",
    kicker: "When you are ready",
    mark: "Partner",
    items: [
      { href: "/app/settings/closing", title: "Marriage fixed or delete", mark: "Family", text: "Mark a marriage, or remove this profile." },
      { href: "/about?tab=help#faq", title: "FAQs", mark: "About", text: "Short answers on Home, Discover, Inbox, Account and plans." },
    ],
  },
] as const;

export function accountInboxCounts(inbox: { chatUnread: number; alertUnread: number; likesPending: number }) {
  return {
    "/app/chat": inbox.chatUnread,
    "/app/interests": inbox.likesPending,
    "/app/alerts": inbox.alertUnread,
  } as Record<string, number>;
}

export function accountOwnerName(
  rows: { id?: string | null; subject_full_name?: string | null; surname?: string | null }[],
  activeId?: string | null,
  fallback?: string | null,
): string {
  const match = rows.find((row) => row.id && row.id === activeId) ?? rows[0];
  const fromProfile = typeof match?.subject_full_name === "string" ? match.subject_full_name.trim() : "";
  const surname = typeof match?.surname === "string" ? match.surname.trim() : "";
  const named = [fromProfile, surname && !fromProfile.toLowerCase().includes(surname.toLowerCase()) ? surname : ""]
    .filter(Boolean)
    .join(" ");
  const fromAccount = typeof fallback === "string" ? fallback.trim() : "";
  return named || fromAccount;
}

export function bannerProfileChip(profileName?: string | null): { label: string; pending: boolean } {
  const name = typeof profileName === "string" ? profileName.trim() : "";
  if (name) return { label: name, pending: false };
  return { label: "Not created yet", pending: true };
}
