/** Short post-login awareness — keep copy tight; full guidance lives in Safety centre. */
export const MEMBER_SAFETY_BRIEF_KEY = "mc-safety-brief-v2";

/** Once per browser tab + sign-in — not an emergency alert, so never fan out per profile remount. */
export const MEMBER_SAFETY_BRIEF_SESSION_KEY = "mc-safety-brief-session-v1";

/** After Got it, wait this long before showing again on a normal Home visit. */
export const MEMBER_SAFETY_BRIEF_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Even if they never log out, remind again at least this often. */
export const MEMBER_SAFETY_BRIEF_MAX_GAP_MS = 48 * 60 * 60 * 1000;

export type SafetyBriefMemory = {
  dismissedAt?: number;
  lastShownAt?: number;
  /** Supabase `last_sign_in_at` when we last showed or dismissed — detects login again. */
  lastSignInAt?: string | null;
};

export const MEMBER_SAFETY_BRIEF = {
  kicker: "Stay safe",
  title: "Quick do’s and don’ts",
  lead: "A profile is only an introduction. Take time before you trust.",
  dos: [
    "Verify carefully — talk, ask family, then trust.",
    "Keep early chats on MarriageConnect.",
    "Block and report money, OTP, or secrecy asks.",
  ],
  donts: [
    "Don’t share mobile, email, or WhatsApp too soon.",
    "Don’t trust photos or stories alone.",
    "Don’t send money, UPI PINs, or private docs.",
  ],
  moreHref: "/app/safety",
  moreLabel: "Safety centre",
} as const;

export function readSafetyBriefMemory(raw: string | null | undefined, now = Date.now()): SafetyBriefMemory {
  if (!raw) return {};
  // Legacy forever-dismiss → start a fresh 24h cooldown from first load after upgrade.
  if (raw === "1") return { dismissedAt: now, lastShownAt: now };
  try {
    const parsed = JSON.parse(raw) as SafetyBriefMemory;
    if (!parsed || typeof parsed !== "object") return {};
    return {
      dismissedAt: typeof parsed.dismissedAt === "number" ? parsed.dismissedAt : undefined,
      lastShownAt: typeof parsed.lastShownAt === "number" ? parsed.lastShownAt : undefined,
      lastSignInAt: typeof parsed.lastSignInAt === "string" ? parsed.lastSignInAt : parsed.lastSignInAt === null ? null : undefined,
    };
  } catch {
    return {};
  }
}

export function writeSafetyBriefMemory(memory: SafetyBriefMemory): string {
  return JSON.stringify(memory);
}

/**
 * Show again:
 * - first time
 * - new login (`last_sign_in_at` changed)
 * - 24h after dismiss
 * - or at most 48h since last show (always-signed-in members)
 */
export function shouldShowSafetyBrief(
  memory: SafetyBriefMemory,
  now: number,
  opts?: { lastSignInAt?: string | null },
): boolean {
  const signIn = opts?.lastSignInAt ?? null;
  if (signIn && signIn !== memory.lastSignInAt) return true;
  if (memory.dismissedAt == null && memory.lastShownAt == null) return true;
  if (memory.dismissedAt != null && now - memory.dismissedAt >= MEMBER_SAFETY_BRIEF_COOLDOWN_MS) return true;
  const anchor = memory.lastShownAt ?? memory.dismissedAt;
  if (anchor != null && now - anchor >= MEMBER_SAFETY_BRIEF_MAX_GAP_MS) return true;
  return false;
}

export function markSafetyBriefShown(memory: SafetyBriefMemory, now: number, lastSignInAt?: string | null): SafetyBriefMemory {
  return {
    ...memory,
    lastShownAt: now,
    lastSignInAt: lastSignInAt ?? memory.lastSignInAt ?? null,
  };
}

export function markSafetyBriefDismissed(memory: SafetyBriefMemory, now: number, lastSignInAt?: string | null): SafetyBriefMemory {
  return {
    dismissedAt: now,
    lastShownAt: now,
    lastSignInAt: lastSignInAt ?? memory.lastSignInAt ?? null,
  };
}

/** Tab session stamp so Home remounts (multi-profile) cannot reopen the brief. */
export function safetyBriefSessionStamp(lastSignInAt?: string | null): string {
  return lastSignInAt?.trim() || "signed-in";
}

export function safetyBriefShownThisSession(raw: string | null | undefined, lastSignInAt?: string | null): boolean {
  return Boolean(raw && raw === safetyBriefSessionStamp(lastSignInAt));
}
