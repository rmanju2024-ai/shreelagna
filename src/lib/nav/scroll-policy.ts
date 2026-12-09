/** Reserved Discover sections that are not profile ids. */
const BROWSE_SECTIONS = new Set(["results", "filter"]);

/** `/browse/<profileId>` — soft peek keeps the list underneath. */
export function isBrowseProfilePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const match = pathname.match(/^\/browse\/([^/]+)\/?$/);
  if (!match) return false;
  return !BROWSE_SECTIONS.has(match[1]!);
}

export function isBrowseSurfacePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname === "/browse" || pathname.startsWith("/browse/");
}

/**
 * Soft profile peeks must not yank Discover scroll to the top — that feels like a
 * stall while the overlay loads. Full page changes still reset scroll.
 */
export function shouldScrollNavToTop(
  previousPath: string | null | undefined,
  nextPath: string | null | undefined,
): boolean {
  if (!nextPath) return false;
  if (!previousPath) return true;
  if (!isBrowseSurfacePath(previousPath) || !isBrowseSurfacePath(nextPath)) return true;

  const prevProfile = isBrowseProfilePath(previousPath);
  const nextProfile = isBrowseProfilePath(nextPath);
  // Open, close, or switch peeks within Discover — keep the list where it was.
  if (prevProfile || nextProfile) return false;
  return true;
}
