"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const WARM_ROUTES = [
  "/browse",
  "/browse/results?view=smart",
  "/app/interests",
  "/app/chat",
  "/app/alerts",
] as const;

/**
 * After login, quietly warm Discover + Inbox so the first tap skips a cold RSC wait.
 */
export function MemberRouteWarmup({ enabled }: { enabled: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      for (const href of WARM_ROUTES) {
        try {
          router.prefetch(href);
        } catch {
          /* ignore */
        }
      }
    };

    const ric = window.requestIdleCallback?.bind(window);
    const idleId = ric ? ric(run, { timeout: 2500 }) : window.setTimeout(run, 400);

    return () => {
      cancelled = true;
      if (ric && typeof idleId === "number") window.cancelIdleCallback?.(idleId);
      else window.clearTimeout(idleId as number);
    };
  }, [enabled, router]);

  return null;
}
