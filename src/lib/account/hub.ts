import { matchingToolsLocked, MATCHING_LOCKED_HIDDEN_ACCOUNT_HREFS } from "@/lib/profile/visibility";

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
      { href: "/app/help?tab=help", title: "Help & support", mark: "Contact", text: "Write to staff." },
      { href: "/app/help?tab=requests", title: "Your requests", mark: "Contact", text: "Status and outcome of notes you sent." },
    ],
  },
  {
    id: "closing",
    title: "This profile",
    kicker: "When you are ready",
    mark: "Partner",
    items: [
      { href: "/app/settings/closing", title: "Marriage fixed or delete", mark: "Family", text: "Mark a marriage, or remove this profile." },
      { href: "/app/help?tab=faq", title: "FAQs", mark: "About", text: "Quick answers about profiles, matches, membership and safety." },
    ],
  },
] as const;

/** Drop matching/safety tools that no longer apply after Marriage fixed or Closed. */
export function accountGroupsForStatus(status: string | null | undefined) {
  if (!matchingToolsLocked(status)) return ACCOUNT_GROUPS;
  const hidden = new Set<string>(MATCHING_LOCKED_HIDDEN_ACCOUNT_HREFS);
  return ACCOUNT_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !hidden.has(item.href)),
  })).filter((group) => group.items.length > 0);
}

export function accountProfileName(profile: { subject_full_name?: string | null; surname?: string | null }): string {
  const name = profile.subject_full_name?.trim().replace(/\s+/g, " ") ?? "";
  const surname = profile.surname?.trim().replace(/\s+/g, " ") ?? "";
  const hasSurname = ` ${name.toLowerCase()} `.includes(` ${surname.toLowerCase()} `);
  return [name, hasSurname ? "" : surname].filter(Boolean).join(" ") || "Unnamed profile";
}

/** Match the Account section without taking over Discover, Inbox or staff tools. */
export function isAccountSection(pathname: string): boolean {
  return pathname === "/app" || pathname === "/app/account" || pathname.startsWith("/app/account/")
    || pathname === "/app/profiles" || pathname.startsWith("/app/profiles/")
    || pathname === "/app/help" || pathname.startsWith("/app/help/")
    || ACCOUNT_GROUPS.some((group) => group.items.some(({ href }) =>
      href.startsWith("/app/") && (pathname === href || pathname.startsWith(`${href}/`)),
    ));
}
