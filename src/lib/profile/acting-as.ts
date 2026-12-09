/** Surfaces where parents must see which profile Discover / Interest is using. */
export function actingAsBarVisible(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  // List only — hide on /browse/[id] so Switch/Close does not cover profile chrome.
  if (pathname === "/browse") return true;
  if (pathname.startsWith("/app/interests")) return true;
  if (pathname.startsWith("/app/chat")) return true;
  if (pathname.startsWith("/app/alerts")) return true;
  if (pathname.startsWith("/app/shortlist")) return true;
  return false;
}

export type ActingAsProfile = {
  id: string;
  name: string;
  kind: string;
  code: string | null;
};
