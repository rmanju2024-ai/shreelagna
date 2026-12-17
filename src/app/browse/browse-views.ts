import type { BrowseCardNote } from "@/app/browse/browse-card";
import { EMPTY_BROWSE_FILTERS, type BrowseFilters } from "@/lib/match/browse-filters";
import type { BrowseScoreRow, BrowseView } from "@/lib/match/browse-match";

export type ViewItem = {
  id: BrowseView;
  label: string;
  short: string;
  hint: string;
  emptyTitle: string;
  emptyLead: string;
};

export const ALL_VIEWS: ViewItem[] = [
  {
    id: "smart",
    label: "Smart picks",
    short: "Smart",
    hint: "Closest to the preferences on your profile.",
    emptyTitle: "No smart picks yet",
    emptyLead: "Try Nearby or Advanced filter.",
  },
  {
    id: "kundali",
    label: "Kundali match / New",
    short: "Kundali / New",
    hint: "New profiles (last 30 days) first, then Kundali score 18+.",
    emptyTitle: "No Kundali matches or new profiles yet",
    emptyLead: "Try Smart picks.",
  },
  {
    id: "nearby",
    label: "Nearby",
    short: "Nearby",
    hint: "Profiles close to where you live.",
    emptyTitle: "No nearby profiles yet",
    emptyLead: "Try Smart picks or change city in Filter.",
  },
  {
    id: "community",
    label: "Same community",
    short: "Community",
    hint: "People from your community and faith circle.",
    emptyTitle: "No community matches yet",
    emptyLead: "Try Smart picks or Advanced filter.",
  },
  {
    id: "custom",
    label: "Advanced filter",
    short: "Filter",
    hint: "Age, city, faith and more.",
    emptyTitle: "No profiles match these choices",
    emptyLead: "Widen age or city, or clear filters.",
  },
];

export const PREVIEW_VIEWS = ALL_VIEWS.filter((item) => item.id !== "custom");

export function viewMeta(id: BrowseView): ViewItem {
  return ALL_VIEWS.find((item) => item.id === id) ?? ALL_VIEWS[0];
}

export function profilesLabel(count: number) {
  return `${count} ${count === 1 ? "profile" : "profiles"}`;
}

export function emptyCopy(view: BrowseView, houseCount: number, filtered: boolean): { title: string; lead: string } {
  const item = viewMeta(view);
  if (view === "custom") {
    return filtered
      ? {
          title: "No one matches these filters",
          lead: "Widen age or city, then Apply.",
        }
      : {
          title: "No eligible profiles right now",
          lead: "Blocked or hidden profiles are excluded.",
        };
  }
  if (houseCount === 0) {
    return {
      title: "Nothing to show here yet",
      lead: "New profiles will appear here.",
    };
  }
  return { title: item.emptyTitle, lead: item.emptyLead };
}

export function notesFor(catalog: Record<string, BrowseCardNote>, rows: BrowseScoreRow[] | undefined): BrowseCardNote[] {
  const out: BrowseCardNote[] = [];
  for (const row of rows ?? []) {
    const card = catalog[row.id];
    if (card) out.push(card);
  }
  return out;
}

export function discoverResultsHref(view: BrowseView, filters: BrowseFilters = EMPTY_BROWSE_FILTERS) {
  const params = new URLSearchParams({ all: "1", view });
  if (view === "custom") {
    if (filters.q.trim()) params.set("q", filters.q.trim());
    if (filters.ageMin) params.set("age_min", String(filters.ageMin));
    if (filters.ageMax) params.set("age_max", String(filters.ageMax));
    (["kind", "country", "state", "city", "religion", "community", "lifestyle", "education", "income"] as const).forEach((key) => {
      if (filters[key].length) params.set(key, filters[key].join(","));
    });
  }
  return `/browse?${params}`;
}

/** Leave Filter / land the Discover feed on a category tab. */
export function discoverFeedHref(view: BrowseView) {
  return view === "smart" ? "/browse" : `/browse?view=${view}`;
}

/** Open Advanced Filter on the live feed so category counts stay intact. */
export function discoverFilterFeedHref() {
  return "/browse?filter=1";
}

export function filterHref(filters: BrowseFilters) {
  const search = new URLSearchParams(discoverResultsHref("custom", filters).split("?")[1] ?? "");
  search.delete("all");
  search.delete("view");
  search.set("filter", "1");
  return `/browse?${search}`;
}
