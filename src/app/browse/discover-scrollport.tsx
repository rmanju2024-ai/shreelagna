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

    function onScroll() {
      const node = ref.current;
      if (!node || node.dataset.frozen === "1") return;
      rememberDiscoverPort(node.scrollTop);
    }
    port.addEventListener("scroll", onScroll, { passive: true });
    return () => {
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
