import { PROFILE_SECTION_NAV, type ProfileEditTarget, type ProfileNavId } from "@/lib/profile/sections";

export type StudioTabId = ProfileNavId;

/** Keep edit studio tabs identical to create wizard / profile view nav. */
export const STUDIO_TABS: readonly {
  id: StudioTabId;
  label: string;
  short: string;
  mark: string;
  page?: number;
}[] = PROFILE_SECTION_NAV.map((tab, index) => ({
  id: tab.id,
  label: tab.label,
  short: tab.short,
  mark: tab.mark,
  page: tab.id === "album" || tab.id === "about" ? undefined : index + 1,
}));

export function studioTabFromSection(section?: ProfileEditTarget): StudioTabId {
  if (!section) return "personal";
  if (STUDIO_TABS.some((item) => item.id === section)) return section as StudioTabId;
  return "personal";
}

export function studioTabId(id: string) {
  return `studio-tab-${id}`;
}

export function studioTabClass(on: boolean, done = false) {
  return `sx-tab is-3d studio-jewel${on ? " is-on is-current" : ""}${done && !on ? " is-done" : ""}`;
}
