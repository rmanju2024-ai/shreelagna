"use client";

import { useEffect } from "react";

const sentAt = new Map<string, number>();

/** Records the view only when the profile is actually on screen, so preloaded neighbours are not counted. */
export function ProfileViewBeacon({ profileId }: { profileId: string }) {
  useEffect(() => {
    const now = Date.now();
    if (now - (sentAt.get(profileId) ?? 0) < 10_000) return;
    sentAt.set(profileId, now);
    void fetch("/api/profile-view", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: profileId }),
      keepalive: true,
    }).catch(() => undefined);
  }, [profileId]);
  return null;
}
