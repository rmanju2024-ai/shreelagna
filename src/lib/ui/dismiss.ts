import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { requestScrollRestore } from "@/lib/ui/scroll-memory";

/** Login/auth pages left in history after OAuth must not trap Close. */
export function isAuthDeadEndPath(pathWithSearch: string) {
  const path = pathWithSearch.split("?")[0] || "/";
  return path === "/login" || path.startsWith("/auth/");
}

/** Close a popup or overlay immediately: prefer history back, then the fallback page. */
export function dismissTo(
  router: AppRouterInstance,
  fallback: string,
  options?: { preferFallback?: boolean },
) {
  if (typeof window !== "undefined") requestScrollRestore();
  if (typeof window === "undefined" || options?.preferFallback) {
    router.replace(fallback, { scroll: false });
    return;
  }
  const here = `${window.location.pathname}${window.location.search}`;
  if (window.history.length > 1) {
    router.back();
    // The URL changes as soon as history moves, but a busy WebView can take a while;
    // judging too early made Close navigate to the fallback a second time.
    window.setTimeout(() => {
      const now = `${window.location.pathname}${window.location.search}`;
      // After re-login, back() often lands on /login?next=… — treat as failure.
      // Section-edit saves also stack (?edit=1&section=…) — still mid-edit counts as failure.
      if (now === here || isAuthDeadEndPath(now) || isProfileEditPath(now)) {
        router.replace(fallback, { scroll: false });
      }
    }, 500);
    return;
  }
  router.replace(fallback, { scroll: false });
}

/** Amend-profile URLs that Close must not treat as a successful leave. */
export function isProfileEditPath(pathWithSearch: string) {
  const [path, query = ""] = pathWithSearch.split("?");
  if (!/^\/app\/profiles\/[^/]+$/.test(path || "")) return false;
  const params = new URLSearchParams(query);
  return params.get("edit") === "1" || params.has("section");
}

const PROFILE_LEAVE: Record<string, { href: string; label: string }> = {
  shortlist: { href: "/app/shortlist", label: "Close" },
  blocked: { href: "/app/blocked", label: "Close" },
  likes: { href: "/app/interests", label: "Close" },
  alerts: { href: "/app/alerts", label: "Close" },
  chat: { href: "/app/chat", label: "Close" },
  discover: { href: "/browse", label: "Close" },
  look: { href: "/desk/look", label: "Close" },
  desk: { href: "/desk/profiles", label: "Close" },
  safety: { href: "/desk/safety", label: "Close" },
  plans: { href: "/app/plans", label: "Close" },
};

const STAFF_PREVIEW_FROM = new Set(["desk", "look", "safety"]);

export function isStaffProfilePreview(from?: string | null) {
  return Boolean(from && STAFF_PREVIEW_FROM.has(from));
}

export function profileLeaveTarget(from?: string | null) {
  if (from && PROFILE_LEAVE[from]) return PROFILE_LEAVE[from];
  return { href: "/browse", label: "Close" };
}

/** Only this in-app destination may be carried forward from Discover results. */
export function discoverResultsReturnHref(value: unknown): string | null {
  if (typeof value !== "string" || /[#\\\r\n]/.test(value)) return null;
  if (/^\/browse\/results(?:\?[^#]*)?$/.test(value)) {
    const query = new URLSearchParams(value.slice("/browse/results".length)).toString();
    return query ? `/browse/results?${query}` : "/browse/results";
  }
  if (!value.startsWith("/browse?")) return null;
  const url = new URL(value, "https://local.invalid");
  if (url.pathname !== "/browse" || url.searchParams.get("all") !== "1") return null;
  return `/browse?${url.searchParams.toString()}`;
}

export function withDiscoverResultsReturn(profileHref: string, resultsHref: string): string {
  const url = new URL(withProfileFrom(profileHref, "discover"), "https://local.invalid");
  url.searchParams.set("returnTo", resultsHref);
  return `${url.pathname}${url.search}`;
}

/** A Discover page link such as "results&view=smart&page=2" is not a profile id. */
export function browseSectionHref(id: string) {
  const [head, ...rest] = id.split("&");
  const name = head.split("?")[0];
  const base = name === "filter" ? "/browse/filter" : name === "results" ? "/browse/results" : null;
  if (!base) return null;
  const q = new URLSearchParams(head.includes("?") ? head.slice(head.indexOf("?") + 1) : "");
  for (const part of rest) {
    const eq = part.indexOf("=");
    const key = eq === -1 ? part : part.slice(0, eq);
    const value = eq === -1 ? "" : part.slice(eq + 1);
    if (key && key !== "page") q.set(key, value);
  }
  q.delete("page");
  const search = q.toString();
  return search ? `${base}?${search}` : base;
}

/** Preserve real query strings when /browse/[id] intercepts filter|results soft navigations. */
export function browseSectionHrefWithSearch(
  id: string,
  searchParams?: Record<string, string | string[] | undefined>,
) {
  const section = browseSectionHref(id);
  if (!section || !searchParams || (id !== "filter" && id !== "results")) return section;
  const url = new URL(section, "https://local.invalid");
  for (const [key, value] of Object.entries(searchParams)) {
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw === "string" && raw.trim()) url.searchParams.set(key, raw);
  }
  return `${url.pathname}${url.search}`;
}

export function profileOpenHref(id: string, from: string) {
  if (from === "look") {
    return `/desk/people?open=${encodeURIComponent(id)}&from=look`;
  }
  if (isStaffProfilePreview(from)) {
    return `/desk/people?open=${encodeURIComponent(id)}&peek=profile`;
  }
  return `/browse/${id}?from=${encodeURIComponent(from)}`;
}

export function withProfileFrom(href: string, from: string) {
  if (!href.startsWith("/browse/") || href.includes("/report")) return href;
  if (/[?&]from=/.test(href)) return href;
  return href.includes("?") ? `${href}&from=${encodeURIComponent(from)}` : `${href}?from=${encodeURIComponent(from)}`;
}
