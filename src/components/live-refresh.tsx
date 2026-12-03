"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refreshes the page when a row changes in `table` for this filter (Supabase Realtime, RLS applies). */
export function LiveRefresh({ table, filter }: { table: string; filter?: string }) {
  const router = useRouter();
  useEffect(() => {
    let cleanup = () => {};
    let timer: number | undefined;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      router.refresh();
    };
    const poll = window.setInterval(refresh, 2000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    void import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      const channel = supabase
        .channel(`live:${table}:${filter ?? "all"}`)
        .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(refresh, 40);
        })
        .subscribe();
      cleanup = () => void supabase.removeChannel(channel);
    });
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      cleanup();
    };
  }, [table, filter, router]);
  return null;
}
