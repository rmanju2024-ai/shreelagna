/** Surfaces where parents must see which profile Discover / Interest is using. */
export function actingAsBarVisible(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (pathname === "/browse" || pathname.startsWith("/browse/")) return true;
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
