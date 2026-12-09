/**
 * After blocking, never reload the blocked profile URL — that lands on
 * "Profile not available" with no clear exit.
 */
export function blockReturnHref(returnTo: string, blockedProfileId: string): string {
  const raw = String(returnTo ?? "").trim();
  const fallback = "/browse";
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;

  const path = raw.split(/[?#]/)[0] ?? "";
  const blockedPath = `/browse/${blockedProfileId}`;
  if (path === blockedPath || path.startsWith(`${blockedPath}/`)) return fallback;

  // Stay inside the app.
  if (
    path === "/browse" ||
    path.startsWith("/browse/") ||
    path.startsWith("/app/") ||
    path.startsWith("/desk/")
  ) {
    return raw;
  }
  return fallback;
}

export function withSafetyFlash(href: string, code: string): string {
  const url = new URL(href, "https://local.invalid");
  url.searchParams.set("safety", code);
  return `${url.pathname}${url.search}`;
}
