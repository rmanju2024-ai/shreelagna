"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { claimResumeRefresh, RESUME_REFRESH_DELAY_MS, resumeNeedsSettle } from "@/lib/ui/resume-refresh";

/** Refreshes the page when a row changes in `table` for this filter (Supabase Realtime, RLS applies). */
export function LiveRefresh({
  table,
  tables,
  filter,
  interval = 0,
  debounceMs = 40,
  refreshAfterRead = false,
}: {
  table?: string;
  tables?: string[];
  filter?: string;
  interval?: number;
  /** Delay before router.refresh after a realtime event (chat list should be calm). */
  debounceMs?: number;
  refreshAfterRead?: boolean;
}) {
  const router = useRouter();
  const names = tables ?? (table ? [table] : []);
  const watch = names.join(",");
  useEffect(() => {
    // The persistent Inbox controls may have rendered before the thread's
    // receipt was saved. Reconcile them once after a successful read —
    // after paint so layout chrome picks up the cleared badges.
    if (!refreshAfterRead) return;
    const timer = window.setTimeout(() => router.refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [router, refreshAfterRead]);
  useEffect(() => {
    let cleanup = () => {};
    let timer: number | undefined;
    let wakeTimer: number | undefined;
    let hiddenAt = 0;
    let refreshing = false;
    const refresh = () => {
      if (document.visibilityState === "hidden" || refreshing) return;
      refreshing = true;
      router.refresh();
      window.setTimeout(() => {
        refreshing = false;
      }, Math.max(1000, interval));
    };
    const poll = interval > 0 ? window.setInterval(refresh, interval) : undefined;
    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        window.clearTimeout(wakeTimer);
        return;
      }
      if (!resumeNeedsSettle(hiddenAt)) return;
      window.clearTimeout(wakeTimer);
      wakeTimer = window.setTimeout(() => {
        if (claimResumeRefresh()) refresh();
      }, RESUME_REFRESH_DELAY_MS);
    };
    document.addEventListener("visibilitychange", onVisible);
    void import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      const channel = supabase.channel(`live:${watch}:${filter ?? "all"}`);
      for (const name of watch.split(",").filter(Boolean)) {
        channel.on("postgres_changes", { event: "*", schema: "public", table: name, ...(filter ? { filter } : {}) }, () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(refresh, Math.max(40, debounceMs));
        });
      }
      channel.subscribe();
      cleanup = () => void supabase.removeChannel(channel);
    });
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(wakeTimer);
      if (poll) window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      cleanup();
    };
  }, [watch, filter, interval, debounceMs, router]);
  return null;
}
