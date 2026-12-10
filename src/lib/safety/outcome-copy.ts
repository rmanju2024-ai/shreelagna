/** Member-facing safety outcomes — never name the reporter or quote desk notes. */

export type SafetyOutcomeKind =
  | "safety_chat_frozen"
  | "safety_chat_opened"
  | "safety_profile_hidden"
  | "safety_profile_listed"
  | "safety_match_held"
  | "safety_match_released";

export type SafetyOutcomeNotice = {
  kind: SafetyOutcomeKind;
  title: string;
  body: string;
  href: string;
};

export function safetyChatFrozenCopy(threadHref: string): SafetyOutcomeNotice {
  return {
    kind: "safety_chat_frozen",
    title: "Chat paused",
    body: "Messaging is paused while we review a safety concern. Earlier messages stay readable.",
    href: threadHref,
  };
}

export function safetyChatOpenedCopy(threadHref: string): SafetyOutcomeNotice {
  return {
    kind: "safety_chat_opened",
    title: "Chat open again",
    body: "You can send messages in this chat again.",
    href: threadHref,
  };
}

export function safetyProfileHiddenCopy(profileId: string): SafetyOutcomeNotice {
  return {
    kind: "safety_profile_hidden",
    title: "Profile paused by staff",
    body: "Your profile is paused while we review a safety concern. It stays off Discover until staff list it again.",
    href: `/app/profiles/${profileId}`,
  };
}

export function safetyProfileListedCopy(profileId: string): SafetyOutcomeNotice {
  return {
    kind: "safety_profile_listed",
    title: "Profile listed again",
    body: "Your profile can appear on Discover again.",
    href: `/app/profiles/${profileId}`,
  };
}

export function safetyMatchHeldCopy(): SafetyOutcomeNotice {
  return {
    kind: "safety_match_held",
    title: "Connection restricted",
    body: "This connection is restricted while we review a safety concern. You cannot open each other’s profiles or send a new interest for now.",
    href: "/app/safety",
  };
}

export function safetyMatchReleasedCopy(): SafetyOutcomeNotice {
  return {
    kind: "safety_match_released",
    title: "Connection open again",
    body: "The earlier safety restriction on this connection has been lifted.",
    href: "/app/safety",
  };
}

/** In-thread banner when staff froze messaging. */
export function safetyChatFrozenBanner(): string {
  return "Messaging is paused while we review a safety concern. You can still read earlier messages.";
}

/** In-thread banner when staff blocked both sides (not a member block). */
export function safetyMatchHeldBanner(): string {
  return "This connection is restricted while we review a safety concern. You can still read earlier messages.";
}
