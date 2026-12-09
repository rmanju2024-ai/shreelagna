"use client";

import { useLayoutEffect, useEffect, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";
import {
  pinDiscoverScroll,
  readDiscoverScroll,
  rememberDiscoverScroll,
} from "@/lib/ui/body-scroll-lock";

/**
 * Keeps Discover where the member left it while a soft profile peek opens/closes.
 * The list page stays mounted under the intercept modal — we only protect scroll.
 */
export function DiscoverScrollKeeper({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    function onScroll() {
      if (isBrowseProfilePath(window.location.pathname)) return;
      rememberDiscoverScroll(window.scrollY);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    if (isBrowseProfilePath(pathname)) return;
    const y = readDiscoverScroll();
    if (y == null || y <= 0) return;
    pinDiscoverScroll(300, y);
  }, [pathname]);

  return children;
}
