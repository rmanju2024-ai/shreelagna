"use client";

import { useEffect } from "react";

/** Keep the create URL on this draft without a second server round trip. */
export function PinDraftUrl({ draftId }: { draftId: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.pathname !== "/app/profiles/new") return;
    if (url.searchParams.get("draft") === draftId) return;
    url.searchParams.set("draft", draftId);
    window.history.replaceState(window.history.state, "", `${url.pathname}?${url.searchParams.toString()}`);
  }, [draftId]);
  return null;
}
