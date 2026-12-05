"use client";

import { useEffect } from "react";

export const LIKES_SEEN_COOKIE = "sl_likes_seen";

/** Marks the Likes page as seen so the header badge only counts interests that arrive afterwards. */
export function LikesSeen() {
  useEffect(() => {
    document.cookie = `${LIKES_SEEN_COOKIE}=${new Date().toISOString()}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  return null;
}
