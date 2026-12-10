"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BANNER_REDUCED_MOTION_MQ,
  BANNER_STILL_SRC,
  BANNER_VIDEO_ATTRS,
  BANNER_VIDEO_SRC,
  bannerVideoMayLoad,
} from "@/components/home/banner-video-policy";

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

function subscribeToMotion(onChange: () => void) {
  const preference = window.matchMedia(BANNER_REDUCED_MOTION_MQ);
  preference.addEventListener("change", onChange);
  return () => preference.removeEventListener("change", onChange);
}

function allowsMotion() {
  return !window.matchMedia(BANNER_REDUCED_MOTION_MQ).matches;
}

function stillOnly() {
  return false;
}

function HomeBannerVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.defaultMuted = true;
    el.muted = true;
    el.playsInline = true;
    el.setAttribute("muted", "");
    el.setAttribute("playsinline", "");
    el.setAttribute("webkit-playsinline", "");
    const tryPlay = () => {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    };
    tryPlay();
    el.addEventListener("loadeddata", tryPlay);
    el.addEventListener("canplay", tryPlay);
    const onVisible = () => {
      if (document.visibilityState === "visible") tryPlay();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      el.removeEventListener("loadeddata", tryPlay);
      el.removeEventListener("canplay", tryPlay);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return (
    <video
      ref={ref}
      src={BANNER_VIDEO_SRC}
      className={BANNER_VIDEO_ATTRS.className}
      autoPlay={BANNER_VIDEO_ATTRS.autoPlay}
      loop={BANNER_VIDEO_ATTRS.loop}
      muted={BANNER_VIDEO_ATTRS.muted}
      playsInline={BANNER_VIDEO_ATTRS.playsInline}
      preload={BANNER_VIDEO_ATTRS.preload}
      controls={BANNER_VIDEO_ATTRS.controls}
      disablePictureInPicture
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
  /** When false, keep the still only. */
  video?: boolean;
}) {
  const motion = useSyncExternalStore(subscribeToMotion, allowsMotion, stillOnly);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const saveData = Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );
    if (
      !bannerVideoMayLoad({
        enabled: video,
        prefersReducedMotion: !motion,
        saveData,
      })
    ) {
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
          src={BANNER_STILL_SRC}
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
