"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NAV_PROGRESS_DONE, NAV_PROGRESS_START } from "@/lib/nav/progress";
import { isBrowseProfilePath, isBrowseSurfacePath, shouldScrollNavToTop } from "@/lib/nav/scroll-policy";
import { unfreezeDiscoverPort } from "@/lib/ui/discover-scrollport";
import { hasOpenOverlay } from "@/lib/ui/page-resume";
import { rememberScroll, requestScrollRestore, restoreScroll, takeScrollRestore } from "@/lib/ui/scroll-memory";

export function NavigationFeedback() {
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search.toString();
  const [loading, setLoading] = useState(false);
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(rememberScroll, 120);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", rememberScroll, true);
    window.addEventListener("popstate", requestScrollRestore);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", rememberScroll, true);
      window.removeEventListener("popstate", requestScrollRestore);
    };
  }, []);

  const navKey = `${pathname}?${query}`;
  const [seenNavKey, setSeenNavKey] = useState(navKey);
  if (seenNavKey !== navKey) {
    setSeenNavKey(navKey);
    setLoading(false);
  }

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const prev = previousPath.current;
    previousPath.current = pathname;

    // Soft profile peek open/close: Discover uses its own scrollport — do not touch window.
    if (
      prev &&
      isBrowseSurfacePath(prev) &&
      isBrowseSurfacePath(pathname) &&
      (isBrowseProfilePath(prev) || isBrowseProfilePath(pathname))
    ) {
      if (isBrowseProfilePath(prev) && !isBrowseProfilePath(pathname)) {
        unfreezeDiscoverPort();
      }
      return;
    }

    if (!hasOpenOverlay()) {
      document.documentElement.style.removeProperty("overflow");
      document.body.style.removeProperty("overflow");
      document.body.style.removeProperty("position");
      document.body.style.removeProperty("touch-action");
    }
    if (!hasOpenOverlay() && !isBrowseProfilePath(pathname)) {
      unfreezeDiscoverPort();
    }

    const back = takeScrollRestore();
    if (back !== null) {
      restoreScroll(back);
      return;
    }

    if (!shouldScrollNavToTop(prev, pathname)) return;
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname, query]);

  useEffect(() => {
    let safety: ReturnType<typeof setTimeout> | undefined;

    function begin() {
      setLoading(true);
      clearTimeout(safety);
      // Same-URL redirects (profile Switch) do not change pathname — clear eventually.
      safety = setTimeout(() => setLoading(false), 10_000);
    }

    function end() {
      clearTimeout(safety);
      setLoading(false);
    }

    function onClick(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (
        !target ||
        event.defaultPrevented ||
        (event.button !== 0 && event.button != null) ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const href = target.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        target.getAttribute("target") === "_blank" ||
        !href.startsWith("/")
      ) {
        return;
      }
      begin();
    }

    function onSubmit(event: Event) {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (!form.hasAttribute("data-nav-progress")) return;
      begin();
    }

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener(NAV_PROGRESS_START, begin);
    window.addEventListener(NAV_PROGRESS_DONE, end);
    return () => {
      clearTimeout(safety);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener(NAV_PROGRESS_START, begin);
      window.removeEventListener(NAV_PROGRESS_DONE, end);
    };
  }, []);

  return (
    <div
      className={`nav-progress${loading ? " is-loading" : ""}`}
      role={loading ? "status" : undefined}
      aria-label={loading ? "Loading" : undefined}
      aria-hidden={loading ? undefined : true}
    />
  );
}
