"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refreshes the page when a row changes in `table` for this filter (Supabase Realtime, RLS applies). */
export function LiveRefresh({
  table,
  tables,
  filter,
  interval = 0,
  refreshAfterRead = false,
}: {
  table?: string;
  tables?: string[];
  filter?: string;
  interval?: number;
  refreshAfterRead?: boolean;
}) {
  const router = useRouter();
  const names = tables ?? (table ? [table] : []);
  const watch = names.join(",");
  useEffect(() => {
    // The persistent Inbox controls may have rendered before the thread's
    // receipt was saved. Reconcile them once after a successful read.
    if (refreshAfterRead) router.refresh();
  }, [router, refreshAfterRead]);
  useEffect(() => {
    let cleanup = () => {};
    let timer: number | undefined;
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
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    void import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      const channel = supabase.channel(`live:${watch}:${filter ?? "all"}`);
      for (const name of watch.split(",").filter(Boolean)) {
        channel.on("postgres_changes", { event: "*", schema: "public", table: name, ...(filter ? { filter } : {}) }, () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(refresh, 40);
        });
      }
      channel.subscribe();
      cleanup = () => void supabase.removeChannel(channel);
    });
    return () => {
      window.clearTimeout(timer);
      if (poll) window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      cleanup();
    };
  }, [watch, filter, interval, router]);
  return null;
}
