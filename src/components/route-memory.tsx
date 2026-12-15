"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { getDiscoverScrollport } from "@/lib/ui/discover-scrollport";
import {
  forgetRoute,
  isEntryPath,
  isRestorablePath,
  readRememberedRoute,
  rememberRoute,
} from "@/lib/ui/route-memory";

function currentPath() {
  return `${window.location.pathname}${window.location.search}`;
}

function currentScrollY() {
  const port = getDiscoverScrollport();
  if (port && port.scrollHeight > port.clientHeight + 1) return port.scrollTop;
  return window.scrollY || document.documentElement.scrollTop || 0;
}

function scrollBackTo(y: number) {
  let tries = 0;
  const step = () => {
    const port = getDiscoverScrollport();
    if (port && port.scrollHeight > port.clientHeight + 1) port.scrollTop = y;
    else window.scrollTo(0, y);
    tries += 1;
    if (tries < 12 && Math.abs(currentScrollY() - y) > 2) window.setTimeout(step, 150);
  };
  window.setTimeout(step, 120);
}

/**
 * Remembers where the member was. When Android discards the backgrounded app and
 * relaunches it on the entry page, return to that page and scroll position.
 */
export function RouteMemory() {
  const router = useRouter();
  const pathname = usePathname();
  const booted = useRef(false);
  const restoring = useRef<string | null>(null);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const saved = readRememberedRoute();
    const installed =
      document.documentElement.dataset.nativeApp === "1" || window.matchMedia("(display-mode: standalone)").matches;
    if (!installed || !saved || !isEntryPath(window.location.pathname) || saved.path === currentPath()) return;
    restoring.current = saved.path;
    router.replace(saved.path);
    if (saved.y > 0) scrollBackTo(saved.y);
  }, [router]);

  useEffect(() => {
    if (restoring.current) {
      if (!pathname || !isRestorablePath(pathname)) restoring.current = null;
      else if (currentPath() !== restoring.current) return;
      else restoring.current = null;
    }
    if (!isRestorablePath(pathname ?? "")) {
      if (pathname === "/login" || pathname?.startsWith("/auth")) forgetRoute();
      return;
    }
    rememberRoute(currentPath(), 0);
  }, [pathname]);

  useEffect(() => {
    function save() {
      if (restoring.current) return;
      rememberRoute(currentPath(), currentScrollY());
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") save();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, []);

  return null;
}
