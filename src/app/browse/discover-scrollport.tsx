"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";
import {
  bindDiscoverScrollport,
  freezeDiscoverPort,
  readDiscoverPortY,
  rememberDiscoverPort,
  restoreDiscoverPort,
  unfreezeDiscoverPort,
} from "@/lib/ui/discover-scrollport";

/**
 * Discover's own scroll container. Soft peeks must not change this node's overflow —
 * only block input — so scrollTop stays put.
 */
export function DiscoverScrollport({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const port = ref.current;
    if (!port) return;
    bindDiscoverScrollport(port);
    restoreDiscoverPort(readDiscoverPortY());

    // Saving the place writes to sessionStorage, which is synchronous. Doing that on every scroll event
    // steals time from the frames that make scrolling smooth, so it waits until the finger pauses.
    let saveTimer: number | undefined;
    // The tab bar slips away while you scroll down and comes back the moment you scroll up, so the list
    // gets the whole screen. Only a data attribute changes, and CSS moves the bar on the compositor.
    let lastY = port.scrollTop;
    let frame = 0;
    function syncBar() {
      frame = 0;
      const node = ref.current;
      if (!node) return;
      const y = node.scrollTop;
      const delta = y - lastY;
      if (y < 72) node.dataset.bar = "shown";
      else if (delta > 10) node.dataset.bar = "hidden";
      else if (delta < -10) node.dataset.bar = "shown";
      if (Math.abs(delta) > 10 || y < 72) lastY = y;
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(syncBar);
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        const node = ref.current;
        if (!node || node.dataset.frozen === "1") return;
        rememberDiscoverPort(node.scrollTop);
      }, 160);
    }
    port.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(saveTimer);
      if (frame) window.cancelAnimationFrame(frame);
      rememberDiscoverPort(port.scrollTop);
      port.removeEventListener("scroll", onScroll);
      bindDiscoverScrollport(null);
    };
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    bindDiscoverScrollport(el);

    if (isBrowseProfilePath(pathname)) {
      freezeDiscoverPort();
      return;
    }

    const y = readDiscoverPortY();
    unfreezeDiscoverPort(y);
    // Re-apply after paint in case back()/layout ran late.
    const t0 = window.setTimeout(() => restoreDiscoverPort(y), 0);
    const t1 = window.setTimeout(() => restoreDiscoverPort(y), 50);
    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
    };
  }, [pathname]);

  return (
    <div ref={ref} className="discover-scrollport" data-discover-scrollport="">
      {children}
    </div>
  );
}
