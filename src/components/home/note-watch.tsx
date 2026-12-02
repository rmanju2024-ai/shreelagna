"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { expertNoteStamp } from "@/app/app/profiles/clear-note";

export function NoteWatch({ ids, seen }: { ids: string[]; seen: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!ids.length) return;
    let stop = false;
    async function look() {
      if (document.visibilityState !== "visible") return;
      const next = await expertNoteStamp(ids);
      if (!stop && next !== seen) router.refresh();
    }
    const timer = window.setInterval(look, 30000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [ids, seen, router]);
  return null;
}
