"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refreshes the page when a row changes in `table` for this filter (Supabase Realtime, RLS applies). */
export function LiveRefresh({ table, tables, filter }: { table?: string; tables?: string[]; filter?: string }) {
  const router = useRouter();
  const names = tables ?? (table ? [table] : []);
  const watch = names.join(",");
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
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      cleanup();
    };
  }, [watch, filter, router]);
  return null;
}
