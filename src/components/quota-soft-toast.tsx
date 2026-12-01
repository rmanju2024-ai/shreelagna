"use client";

import type { QuotaSoftNotice } from "@/lib/membership/quota-notice";

const EVENT = "mc-quota-soft";
const LOGIN_KEY = (userId: string) => `mc-quota-login:${userId}`;

export function emitQuotaSoft(notice: QuotaSoftNotice | null | undefined) {
  if (!notice || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: notice }));
}

export function clearQuotaLoginReminder(userId?: string) {
  if (typeof sessionStorage === "undefined") return;
  if (userId) {
    sessionStorage.removeItem(LOGIN_KEY(userId));
    return;
  }
  for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
    const key = sessionStorage.key(i);
    if (key?.startsWith("mc-quota-login:")) sessionStorage.removeItem(key);
  }
}

/** Plan dates and counts stay on the homepage. This no longer opens a popup. */
export function QuotaLoginReminder({ userId: _userId }: { userId: string }) {
  return null;
}

export function QuotaSoftHost() {
  return null;
}
