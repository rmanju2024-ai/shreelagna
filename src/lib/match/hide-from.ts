import { asStringList } from "@/lib/profile/multi-values";

function norm(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** True when this viewer’s community or city is on the profile’s hide list. */
export function hiddenFromViewer(
  profile: { hide_from_communities?: unknown; hide_from_cities?: unknown },
  viewer: { community?: string | null; city?: string | null },
): boolean {
  const community = norm(viewer.community);
  const city = norm(viewer.city);
  const communities = asStringList(profile.hide_from_communities).map(norm);
  const cities = asStringList(profile.hide_from_cities).map(norm);
  if (community && communities.includes(community)) return true;
  if (city && cities.includes(city)) return true;
  return false;
}
