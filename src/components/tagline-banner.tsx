"use client";

import { SITE_TAGLINE } from "@/lib/brand";

/** Tagline written one letter at a time. The banner itself stays still. */
export function TaglineBanner({ className = "" }: { className?: string }) {
  return (
    <span className={`brand-header-tagline ${className}`.trim()} aria-label={SITE_TAGLINE}>
      {SITE_TAGLINE.split("").map((ch, i) => (
        <span key={`${ch}-${i}`} className="tagline-letter" style={{ ["--i" as string]: i }} aria-hidden>
          {ch === " " ? "\u00a0" : ch}
        </span>
      ))}
    </span>
  );
}
