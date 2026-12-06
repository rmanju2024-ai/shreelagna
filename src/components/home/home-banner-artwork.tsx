"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";

type Corner = "tl" | "tr" | "bl" | "br";

function CornerOrnament({ pos }: { pos: Corner }) {
  const sx = pos === "tr" || pos === "br" ? -1 : 1;
  const sy = pos === "bl" || pos === "br" ? -1 : 1;
  return (
    <svg
      className={`pearl-corner ${pos}`}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden
      style={{ transform: `scale(${sx},${sy})` }}
    >
      <path
        d="M5 32 L5 8 Q5 5 8 5 L32 5"
        stroke="#d4a843"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M5 24 L5 12 Q5 9 8 9 L20 9"
        stroke="#d4a843"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity=".55"
      />
      <circle cx="5" cy="32" r="3.2" fill="#d4a843" />
      <circle cx="32" cy="5" r="3.2" fill="#d4a843" />
      <circle cx="5" cy="5" r="5" stroke="#d4a843" strokeWidth="2" />
      <circle cx="5" cy="5" r="2" fill="#d4a843" />
      <circle cx="5" cy="18" r="1.5" fill="#d4a843" opacity=".45" />
      <circle cx="18" cy="5" r="1.5" fill="#d4a843" opacity=".45" />
    </svg>
  );
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotion(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION);
  preference.addEventListener("change", onChange);
  return () => preference.removeEventListener("change", onChange);
}

function allowsMotion() {
  return !window.matchMedia(REDUCED_MOTION).matches;
}

function stillOnly() {
  return false;
}

function HomeBannerVideo() {
  const [playing, setPlaying] = useState(false);
  return (
    <video
      src="/banner.mp4"
      className="lotus-lake-video"
      autoPlay
      loop
      muted
      playsInline
      preload="none"
      style={{ opacity: playing ? 1 : 0 }}
      onPlaying={() => setPlaying(true)}
      onError={() => setPlaying(false)}
    />
  );
}

/** Still-first hero art. Video mounts after idle so first paint stays light. */
export function HomeBannerArtwork({
  className = "lotus-lake is-hero",
  corners = true,
  video = true,
}: {
  className?: string;
  corners?: boolean;
  /** When false, keep the still only (create / aside surfaces). */
  video?: boolean;
}) {
  const motion = useSyncExternalStore(subscribeToMotion, allowsMotion, stillOnly);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 820px)").matches;
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    if (!video || !motion || narrow || saveData) {
      setVideoReady(false);
      return;
    }
    let cancelled = false;
    const arm = () => {
      if (!cancelled) setVideoReady(true);
    };
    const idle = window.requestIdleCallback?.(arm, { timeout: 900 });
    const timer = idle == null ? window.setTimeout(arm, 280) : null;
    return () => {
      cancelled = true;
      if (idle != null) window.cancelIdleCallback?.(idle);
      if (timer != null) window.clearTimeout(timer);
    };
  }, [motion, video]);

  return (
    <>
      <div className={className} aria-hidden="true">
        <Image
          src="/graphics/home-banner-still.webp"
          alt=""
          fill
          unoptimized
          loading="eager"
          fetchPriority="high"
          className="home-banner-still"
        />
        {video && motion && videoReady ? <HomeBannerVideo /> : null}
      </div>
      {corners ? (
        <>
          <CornerOrnament pos="tl" />
          <CornerOrnament pos="tr" />
          <CornerOrnament pos="bl" />
          <CornerOrnament pos="br" />
        </>
      ) : null}
    </>
  );
}

/** Shared banner used on login / create. Same still-first path as Home. */
export function KalyanBanner({
  intensity = "hero",
}: {
  intensity?: "hero" | "wash";
  presentation?: "cover" | "complete";
  veil?: boolean;
}) {
  const wash = intensity === "wash";
  return (
    <HomeBannerArtwork
      className={`lotus-lake${wash ? " is-wash" : " is-hero"}`}
      corners={!wash}
    />
  );
}
