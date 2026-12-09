"use client";

import { useEffect } from "react";
import { syncBodyScrollLockForResume } from "@/lib/ui/page-resume";

/**
 * Heals chrome after phone lock/unlock: bfcache restore and visibility resume
 * can leave body scroll locked or soft-nav peeks abandoned mid-flight.
 */
export function PageResumeGuard() {
  useEffect(() => {
    function heal() {
      syncBodyScrollLockForResume();
    }

    function onPageShow(event: PageTransitionEvent) {
      // Persisted = restored from bfcache without a full React remount.
      if (event.persisted) heal();
    }

    function onVisibility() {
      if (document.visibilityState === "visible") heal();
    }

    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
