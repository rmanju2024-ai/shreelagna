/**
 * After Switching profiles, never return to a URL that belonged only to the
 * previous profile (thread / browse card) — that surfaces as a 404.
 */
export function profileSwitchReturnPath(next: string | null | undefined, fallback = "/browse"): string {
  const raw = String(next ?? "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return fallback;

  const qIndex = raw.indexOf("?");
  const path = qIndex === -1 ? raw : raw.slice(0, qIndex);
  const search = qIndex === -1 ? "" : raw.slice(qIndex);

  // /app/chat/<threadId> is owned by the previous working profile.
  if (/^\/app\/chat\/[^/]+\/?$/.test(path)) return "/app/chat";

  // Soft-open member cards are not transferable across profiles.
  if (
    /^\/browse\/[^/]+\/?$/.test(path) &&
    path !== "/browse/results" &&
    path !== "/browse/filter"
  ) {
    return "/browse";
  }

  if (path.startsWith("/browse/") && path.endsWith("/report")) return "/browse";

  return `${path}${search}` || fallback;
}
