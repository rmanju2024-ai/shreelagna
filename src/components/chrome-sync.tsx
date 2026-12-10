"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { RESUME_REFRESH_DELAY_MS, resumeNeedsSettle } from "@/lib/ui/resume-refresh";

export const CHROME_BADGE_REFRESH_MS = 180_000;

/**
 * Quietly refresh dock badges while the tab stays open.
 * Do not router.refresh() on every Inbox click — that re-ran the whole page and felt slow.
 */
export function ChromeSync() {
  const router = useRouter();

  useEffect(() => {
    let hiddenAt = 0;
    let wakeTimer: number | undefined;
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        window.clearTimeout(wakeTimer);
        return;
      }
      // After a phone lock, wait a beat so session cookies settle before RSC refresh.
      const delay = resumeNeedsSettle(hiddenAt) ? RESUME_REFRESH_DELAY_MS : 0;
      window.clearTimeout(wakeTimer);
      wakeTimer = window.setTimeout(refresh, delay);
    };
    const tick = window.setInterval(refresh, CHROME_BADGE_REFRESH_MS);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(wakeTimer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  return null;
}
