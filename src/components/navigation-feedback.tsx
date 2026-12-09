"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { NAV_PROGRESS_DONE, NAV_PROGRESS_START } from "@/lib/nav/progress";
import { isBrowseProfilePath, isBrowseSurfacePath, shouldScrollNavToTop } from "@/lib/nav/scroll-policy";
import { captureDiscoverScroll, pinDiscoverScroll, rememberDiscoverPath } from "@/lib/ui/body-scroll-lock";

export function NavigationFeedback() {
  const pathname = usePathname();
  const search = useSearchParams();
  const query = search.toString();
  const [loading, setLoading] = useState(false);
  const previousPath = useRef<string | null>(null);

  useEffect(() => {
    setLoading(false);
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const prev = previousPath.current;
    previousPath.current = pathname;

    // Closing a soft profile peek: put Discover back where the member left it.
    if (
      prev &&
      isBrowseProfilePath(prev) &&
      isBrowseSurfacePath(pathname) &&
      !isBrowseProfilePath(pathname)
    ) {
      pinDiscoverScroll(400);
      return;
    }

    // Opening a peek: keep the pre-click place (do not overwrite with post-nav 0).
    if (
      prev &&
      isBrowseSurfacePath(prev) &&
      !isBrowseProfilePath(prev) &&
      isBrowseProfilePath(pathname)
    ) {
      rememberDiscoverPath(prev.includes("?") || !query ? prev : `${prev}?${query}`);
      const y = captureDiscoverScroll(window.scrollY);
      pinDiscoverScroll(500, y);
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
