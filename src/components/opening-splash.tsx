"use client";

import { useEffect } from "react";
import { SiteName } from "@/components/site-name";
import { TaglineBanner } from "@/components/tagline-banner";

function installedApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

/** First screen of the installed app: same heart, name, and tagline as the homepage. */
export function OpeningSplash() {
  useEffect(() => {
    const root = document.documentElement;
    if (!installedApp()) {
      delete root.dataset.opening;
      return;
    }
    root.dataset.opening = "1";
    const timer = window.setTimeout(() => {
      delete root.dataset.opening;
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="opening-splash" role="status" aria-label="Marriage Connect.in">
      <svg width="112" height="104" viewBox="0 0 72 68" aria-hidden>
        <path d="M36 60 C22 52 6 40 4 24 3 13 11 5 20 5 26 5 31 9 36 16" fill="#a02030" />
        <path d="M36 60 C50 52 66 40 68 24 69 13 61 5 52 5 46 5 41 9 36 16" fill="#e8b23a" />
      </svg>
      <p className="opening-splash-name">
        <SiteName />
      </p>
      <div className="opening-tagline">
        <span className="opening-spark is-a" aria-hidden>✦</span>
        <span className="opening-spark is-b" aria-hidden>♥</span>
        <span className="opening-spark is-c" aria-hidden>✦</span>
        <span className="opening-spark is-d" aria-hidden>♥</span>
        <TaglineBanner className="opening-splash-line" />
      </div>
    </div>
  );
}
