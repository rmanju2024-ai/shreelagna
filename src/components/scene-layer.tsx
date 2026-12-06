"use client";

import { useEffect, useState } from "react";
import { WeddingScreensaver } from "@/components/wedding-screensaver";
import { parseScene, writeSceneCookie, type SceneId } from "@/lib/ui/scenes";

const MOBILE_QUERY = "(max-width: 820px)";

export function SceneLayer({ initial }: { initial: SceneId }) {
  const [scene, setScene] = useState<SceneId>(initial);
  const [showFx, setShowFx] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.scene = initial;
    if (/(?:^|; )sl_scene=jewel(?:;|$)/.test(document.cookie)) {
      writeSceneCookie(initial);
    }
    const onScene = (event: Event) => {
      const id = parseScene((event as CustomEvent<string>).detail);
      setScene(id);
    };
    window.addEventListener("sl-scene", onScene);
    return () => window.removeEventListener("sl-scene", onScene);
  }, [initial]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = window.matchMedia(MOBILE_QUERY);
    if (reduced.matches || mobile.matches) return;

    let cancelled = false;
    const arm = () => {
      if (!cancelled) setShowFx(true);
    };
    const idle = window.requestIdleCallback?.(arm, { timeout: 1400 });
    const timer = idle == null ? window.setTimeout(arm, 500) : null;

    const syncPause = () => {
      const quiet = document.hidden || reduced.matches || mobile.matches;
      setPaused(quiet);
      if (quiet) setShowFx(false);
    };
    syncPause();
    document.addEventListener("visibilitychange", syncPause);
    reduced.addEventListener("change", syncPause);
    mobile.addEventListener("change", syncPause);

    return () => {
      cancelled = true;
      if (idle != null) window.cancelIdleCallback?.(idle);
      if (timer != null) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncPause);
      reduced.removeEventListener("change", syncPause);
      mobile.removeEventListener("change", syncPause);
    };
  }, []);

  return (
    <div className={`scene-layer is-${scene}${paused ? " is-paused" : ""}`} aria-hidden>
      {showFx ? <WeddingScreensaver tone={scene} /> : null}
    </div>
  );
}
