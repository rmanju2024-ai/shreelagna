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
    const el = ref.current;
    if (!el) return;
    bindDiscoverScrollport(el);
    restoreDiscoverPort(readDiscoverPortY());

    function onScroll() {
      if (el.dataset.frozen === "1") return;
      rememberDiscoverPort(el.scrollTop);
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      rememberDiscoverPort(el.scrollTop);
      el.removeEventListener("scroll", onScroll);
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
