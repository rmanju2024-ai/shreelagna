export const CONTACT_TOPICS = {
  general: "General help",
  profile: "Profile setup or review",
  account: "Account or sign-in",
  privacy: "Privacy or account deletion",
  verification: "Verification",
  membership: "Membership or payments",
  matches: "Matches or chat",
} as const;

export type ContactTopic = keyof typeof CONTACT_TOPICS;

export function contactTopic(value: string | null): ContactTopic {
  return value && Object.hasOwn(CONTACT_TOPICS, value) ? value as ContactTopic : "general";
}
