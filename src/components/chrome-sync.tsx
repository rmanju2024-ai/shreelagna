"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { claimResumeRefresh, RESUME_REFRESH_DELAY_MS, resumeNeedsSettle } from "@/lib/ui/resume-refresh";

/** Quiet fallback if a realtime event was missed while the tab stayed open. */
export const CHROME_BADGE_REFRESH_MS = 30_000;
/** Collapse a burst of DB events into one planned refresh. */
export const CHROME_LIVE_DEBOUNCE_MS = 250;
/**
 * Site-wide badge refresh must not run on every chat keystroke.
 * Event-driven wake is fine; this gap caps how often chrome re-renders.
 */
export const CHROME_LIVE_MIN_GAP_MS = 15_000;

/**
 * Keep dock badges and Inbox counts current without polling every second.
 * Realtime only wakes on real DB changes; refreshes are throttled to at most
 * about once per 15s, with a 30s quiet fallback.
 */
export function ChromeSync() {
  const router = useRouter();

  useEffect(() => {
    let hiddenAt = 0;
    let wakeTimer: number | undefined;
    let liveTimer: number | undefined;
    let refreshing = false;
    let lastRefreshAt = 0;
    let cleanupLive = () => {};

    const refresh = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || refreshing) return;
      refreshing = true;
      lastRefreshAt = Date.now();
      router.refresh();
      window.setTimeout(() => {
        refreshing = false;
      }, 800);
    };
    const refreshSoon = () => {
      const elapsed = Date.now() - lastRefreshAt;
      const wait = Math.max(CHROME_LIVE_DEBOUNCE_MS, CHROME_LIVE_MIN_GAP_MS - elapsed);
      window.clearTimeout(liveTimer);
      liveTimer = window.setTimeout(refresh, wait);
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        window.clearTimeout(wakeTimer);
        return;
      }
      // After a phone lock, wait a beat so session cookies settle before RSC refresh.
      if (!resumeNeedsSettle(hiddenAt)) return;
      window.clearTimeout(wakeTimer);
      wakeTimer = window.setTimeout(() => {
        if (claimResumeRefresh()) refresh();
      }, RESUME_REFRESH_DELAY_MS);
    };

    const tick = window.setInterval(refresh, CHROME_BADGE_REFRESH_MS);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);

    void import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      const channel = supabase.channel("chrome-live-badges");
      for (const table of ["notices", "interests", "messages"] as const) {
        channel.on("postgres_changes", { event: "*", schema: "public", table }, refreshSoon);
      }
      channel.subscribe();
      cleanupLive = () => void supabase.removeChannel(channel);
    });

    return () => {
      window.clearInterval(tick);
      window.clearTimeout(wakeTimer);
      window.clearTimeout(liveTimer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      cleanupLive();
    };
  }, [router]);

  return null;
}
