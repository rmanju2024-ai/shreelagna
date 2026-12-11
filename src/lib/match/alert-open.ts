/** Browse member peeks (not Discover results / report). */
export function isBrowseMemberHref(href: string) {
  const path = href.split("?")[0] || "";
  if (!path.startsWith("/browse/")) return false;
  if (path.includes("/report")) return false;
  if (path === "/browse/results" || path.startsWith("/browse/results/")) return false;
  return true;
}

/**
 * After a declined (or deleted) interest, older Alerts must not reopen that profile.
 * Inbox / plans / chat links stay open.
 */
export function alertOpenHref(opts: {
  href: string | null;
  matchProfileId: string | null | undefined;
  closedPeerIds: ReadonlySet<string>;
}): string | null {
  const { href, matchProfileId, closedPeerIds } = opts;
  if (!href) return null;
  if (matchProfileId && closedPeerIds.has(matchProfileId) && isBrowseMemberHref(href)) {
    return null;
  }
  return href;
}
