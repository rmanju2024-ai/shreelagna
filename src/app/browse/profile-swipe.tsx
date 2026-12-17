"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readProfileNeighbours } from "@/lib/ui/profile-trail";
import { useIsClient } from "@/lib/ui/use-is-client";

type Neighbours = ReturnType<typeof readProfileNeighbours>;

const BLOCKED = "input, textarea, select, video, audio, [data-no-swipe], .pv-lightbox";
const MIN_DX = 60;

// Only the newest mounted copy owns the arrows and swipe; a leftover copy from an earlier profile stays silent.
let owner = 0;
let seq = 0;
const listeners = new Set<() => void>();
const setOwner = (value: number) => {
  owner = value;
  listeners.forEach((fn) => fn());
};
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Big side arrows plus swipe: next/previous profile in the list the member came from. */
export function ProfileSwipe({ profileId, disabled = false }: { profileId: string; disabled?: boolean }) {
  const router = useRouter();
  const mounted = useIsClient();
  const [near, setNear] = useState<Neighbours>(null);
  const [, startTransition] = useTransition();
  const [deepFor, setDeepFor] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const me = useRef(0);
  if (!me.current) me.current = ++seq;
  const live = useSyncExternalStore(subscribe, () => owner === me.current, () => false);

  useLayoutEffect(() => {
    const id = me.current;
    setOwner(id);
    return () => {
      if (owner === id) setOwner(0);
    };
  }, [profileId]);

  useEffect(() => {
    if (!near || disabled || !live) return;
    setHint(true);
    const timer = window.setTimeout(() => setHint(false), 7000);
    return () => window.clearTimeout(timer);
  }, [near === null, disabled, live]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const found = readProfileNeighbours(profileId);
    setNear(found);
    setHint(false);
    for (const el of document.querySelectorAll<HTMLElement>(".portrait-peek-modal, .portrait-peek-modal .portrait-sheet")) {
      el.scrollTop = 0;
    }
  }, [profileId]);

  // The closest profiles load first; the rest follow once the open one has settled.
  useEffect(() => {
    const timer = window.setTimeout(() => setDeepFor(profileId), 1500);
    return () => window.clearTimeout(timer);
  }, [profileId]);

  useEffect(() => {
    if (!near || disabled || !live) return;
    let startX = 0;
    let startY = 0;
    let tracking = false;

    const go = (href: string | null) => {
      if (!href) return;
      startTransition(() => router.replace(href, { scroll: false }));
    };
    const onStart = (event: TouchEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      tracking = event.touches.length === 1 && !target?.closest(BLOCKED);
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
    };
    const decide = (x: number, y: number) => {
      if (!tracking) return;
      const dx = x - startX;
      const dy = y - startY;
      if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      tracking = false;
      go(dx < 0 ? near.next : near.prev);
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch) decide(touch.clientX, touch.clientY);
    };
    const onEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (touch) decide(touch.clientX, touch.clientY);
      tracking = false;
    };
    const onDown = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      tracking = event.button === 0 && !target?.closest(`${BLOCKED}, a, button`);
      startX = event.clientX;
      startY = event.clientY;
    };
    const onUp = (event: MouseEvent) => {
      decide(event.clientX, event.clientY);
      tracking = false;
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowRight") go(near.next);
      if (event.key === "ArrowLeft") go(near.prev);
    };

    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", onEnd, { passive: true });
    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onEnd);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [near, disabled, live, router]);

  if (!mounted || !live || !near || disabled) return null;
  const move = (href: string | null) => href && startTransition(() => router.replace(href, { scroll: false }));
  return createPortal(
    <div className={hint ? "pv-swipe-layer is-hint" : "pv-swipe-layer"} role="group" aria-label="Browse profiles">
      {near.prev ? (
        <button type="button" className="pv-swipe-arrow is-prev" aria-label="Previous profile" onClick={() => move(near.prev)}>
          ‹
        </button>
      ) : null}
      {near.next ? (
        <button type="button" className="pv-swipe-arrow is-next" aria-label="Next profile" onClick={() => move(near.next)}>
          ›
        </button>
      ) : null}
      {near.warm.slice(0, deepFor === profileId ? undefined : 3).map((href) => (
        <Link key={href} href={href} prefetch replace scroll={false} tabIndex={-1} aria-hidden className="pv-swipe-preload">
          .
        </Link>
      ))}
      {hint ? <span className="pv-swipe-tip" aria-hidden>‹ Swipe left or right to view the next profile ›</span> : null}
      <span className="pv-swipe-count" aria-live="polite">{`${near.index + 1} of ${near.total}`}</span>
    </div>,
    document.body,
  );
}