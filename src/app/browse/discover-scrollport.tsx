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
 * Discover's own scroll container. Window/history scroll no longer owns the list,
 * so soft profile peeks cannot yank or refresh the place you were reading.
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

    unfreezeDiscoverPort(readDiscoverPortY());
    const id = window.setTimeout(() => restoreDiscoverPort(readDiscoverPortY()), 0);
    return () => window.clearTimeout(id);
  }, [pathname]);

  return (
    <div ref={ref} className="discover-scrollport" data-discover-scrollport="">
      {children}
    </div>
  );
}
