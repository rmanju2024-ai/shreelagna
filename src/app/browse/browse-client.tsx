"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { DiscoverScrollport } from "@/app/browse/discover-scrollport";
import {
  browseFiltersActive, browseFilterSummary, EMPTY_BROWSE_FILTERS, profileFitsBrowse, type BrowseFilters,
} from "@/lib/match/browse-filters";
import { type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import {
  DISCOVER_BATCH_SIZE, DISCOVER_SCAN_MAX_BATCHES, type DiscoverFeedInfo, type DiscoverPageInfo,
} from "@/lib/match/browse-query";

const DISCOVER_VIEW_ALL_CAP = DISCOVER_BATCH_SIZE * DISCOVER_SCAN_MAX_BATCHES;
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
import { withDiscoverResultsReturn } from "@/lib/ui/dismiss";
import { HardNavLink } from "@/components/hard-nav-link";
import { NavGlyph } from "@/components/nav-icons";
import { OwnerGate } from "@/components/owner-gate";

type ViewItem = {
  id: BrowseView;
  label: string;
  short: string;
  hint: string;
  empty: string;
};

const DEFAULT_VIEWS: ViewItem[] = [
  {
    id: "smart",
    label: "Smart picks",
    short: "Smart",
    hint: "Closest to what you asked for",
    empty: "No matching profiles here yet",
  },
  { id: "kundali", label: "Kundali match", short: "Kundali", hint: "Charts that align · 18 of 36+", empty: "No kundali matches here yet" },
];

const EXTRA_VIEWS: ViewItem[] = [
  { id: "nearby", label: "Nearby", short: "Nearby", hint: "Close to where you live", empty: "No nearby profiles yet" },
  { id: "community", label: "Same community", short: "Community", hint: "People from your community", empty: "No one from your community yet" },
  { id: "custom", label: "Advanced filter", short: "Filter", hint: "Age, city, community and more", empty: "No profiles match these choices" },
];

const ALL_VIEWS = [...DEFAULT_VIEWS, ...EXTRA_VIEWS];
const PREVIEW_VIEWS = ALL_VIEWS.filter((item) => item.id !== "custom");
export const DISCOVER_PREVIEW_LIMIT = 10;
/** @deprecated Kept for older tests; Discover feed no longer uses a sliding row window. */
export const DISCOVER_ROW_WINDOW = 4;
export const DISCOVER_RESULTS_PAGE_SIZE = 10;
export const ADVANCED_FILTER_HREF = "/browse/filter";
export type DiscoverNotice = "sign_in" | "new_profile" | "choose_profile" | "restricted" | "retry";

export function discoverRowStart(current: number, delta: number, count: number, visible = DISCOVER_ROW_WINDOW) {
  const max = Math.max(0, count - Math.max(1, visible));
  return Math.min(max, Math.max(0, current + delta));
}

function fitsCustom(note: BrowseCardNote, filters: BrowseFilters): boolean {
  return profileFitsBrowse(
    {
      date_of_birth: note.date_of_birth,
      profile_type: note.profile_type,
      current_country: note.current_country,
      current_state: note.state,
      current_city: note.city,
      religion_name: note.religion,
      community_name: note.community,
      diet: note.diet,
      qualification: note.education,
      income_band: note.income_band,
    },
    filters,
  );
}

function emptyLine(view: BrowseView, houseCount: number, filtered: boolean): string {
  if (view === "custom") {
    return filtered
      ? "No one matches these filters. Widen the age or the city."
      : "No eligible profiles right now. Blocks, past interests, or hide-from settings can shrink this list.";
  }
  if (houseCount === 0) return "No profiles to show in this category yet.";
  if (view === "nearby") return "No nearby profiles here yet. Try Smart picks or change the location filter.";
  if (view === "community") return "No profiles from your community here yet. Try Smart picks or Advanced filter.";
  if (view === "kundali") return "No Kundali score of 18 or more here yet. Try another category.";
  return "No close match in Smart picks. Try Nearby or Advanced filter.";
}
function notesFor(catalog: Record<string, BrowseCardNote>, rows: BrowseScoreRow[] | undefined): BrowseCardNote[] {
  const out: BrowseCardNote[] = [];
  for (const row of rows ?? []) {
    const card = catalog[row.id];
    if (!card) continue;
    // Ranking labels stay off the card — Discover shows profile facts only.
    out.push(card);
  }
  return out;
}

export function discoverResultsHref(view: BrowseView, filters: BrowseFilters = EMPTY_BROWSE_FILTERS) {
  const params = new URLSearchParams({ view });
  if (view === "custom") {
    if (filters.ageMin) params.set("age_min", String(filters.ageMin));
    if (filters.ageMax) params.set("age_max", String(filters.ageMax));
    (["kind", "country", "state", "city", "religion", "community", "lifestyle", "education", "income"] as const).forEach((key) => {
      if (filters[key].length) params.set(key, filters[key].join(","));
    });
  }
  return `/browse/results?${params}`;
}

/** Leave Filter / land the Discover feed on a category tab. */
export function discoverFeedHref(view: BrowseView) {
  return view === "smart" ? "/browse" : `/browse?view=${view}`;
}

function filterHref(filters: BrowseFilters) {
  const search = new URLSearchParams(discoverResultsHref("custom", filters).split("?")[1]);
  search.delete("view");
  return search.size ? `${ADVANCED_FILTER_HREF}?${search}` : ADVANCED_FILTER_HREF;
}

const JOURNEY_LINKS = [
  {
    href: "/app/shortlist",
    icon: "shortlist",
    label: "Shortlist",
    tip: "Shortlist — saved to revisit",
  },
  {
    href: "/app/blocked",
    icon: "block",
    label: "Blocked",
    tip: "Blocked — hidden from Discover",
  },
] as const;

function DiscoverJourney() {
  return (
    <nav className="sx-journey" aria-label="Your Discover journey">
      {JOURNEY_LINKS.map((item) => (
        <Link key={item.href} href={item.href} className="sx-journey-ico" aria-label={item.tip}>
          <NavGlyph name={item.icon} />
          <span className="sx-journey-tip">{item.tip}</span>
        </Link>
      ))}
    </nav>
  );
}

function feedTabCount(
  item: ViewItem,
  notes: BrowseCardNote[],
  feedInfo: DiscoverFeedInfo | undefined,
): number | undefined {
  if (!feedInfo) return notes.length;
  return feedInfo.counts?.[item.id];
}

function feedHasMore(
  item: ViewItem,
  notes: BrowseCardNote[],
  count: number | undefined,
  gate: string | undefined,
): boolean {
  if (count == null) return !gate;
  return count > notes.length;
}

export function BrowseClient({
  lookingFor,
  notice,
  noticeKind,
  ownerGate = null,
  ownerHref = "/app",
  user,
  error,
  initialView,
  initialFilters,
  catalog,
  lists,
  viewNotes,
  religions,
  communities,
  fullResults = false,
  filterPage = false,
  serverResults,
  feedInfo,
  fromProfile,
}: {
  lookingFor: string | null;
  notice: string | null;
  noticeKind?: DiscoverNotice;
  ownerGate?: string | null;
  ownerHref?: string;
  user: boolean;
  error?: string;
  initialView: BrowseView;
  initialFilters: BrowseFilters;
  catalog: Record<string, BrowseCardNote>;
  lists: Record<BrowseView, BrowseScoreRow[]>;
  viewNotes?: Partial<Record<BrowseView, string>>;
  religions: string[];
  communities: string[];
  fullResults?: boolean;
  filterPage?: boolean;
  serverResults?: DiscoverPageInfo;
  feedInfo?: DiscoverFeedInfo;
  fromProfile?: {
    country?: string[];
    state?: string[];
    city?: string[];
    religion?: string[];
    community?: string[];
    lifestyle?: string[];
    education?: string[];
    income?: string[];
  };
}) {
  const [filters, setFilters] = useState<BrowseFilters>(
    initialView === "custom" ? initialFilters : EMPTY_BROWSE_FILTERS,
  );
  const [page, setPage] = useState(1);
  const [customApplied, setCustomApplied] = useState(
    initialView === "custom" && JSON.stringify(initialFilters) !== JSON.stringify(EMPTY_BROWSE_FILTERS),
  );
  const startingFeed: BrowseView =
    filterPage || initialView === "custom"
      ? "custom"
      : PREVIEW_VIEWS.some((item) => item.id === initialView)
        ? initialView
        : "smart";
  const [feedTab, setFeedTab] = useState<BrowseView>(startingFeed);

  const rankedByView = useMemo(() => {
    const next = {} as Record<BrowseView, BrowseCardNote[]>;
    (Object.keys(lists) as BrowseView[]).forEach((key) => {
      const rows = notesFor(catalog, lists[key]);
      next[key] = !serverResults && key === "custom" && customApplied ? rows.filter((note) => fitsCustom(note, filters)) : rows;
    });
    return next;
  }, [catalog, lists, filters, customApplied, serverResults]);

  const houseCount = feedInfo?.sampled ?? notesFor(catalog, lists.custom).length;
  const currentView = ALL_VIEWS.find((item) => item.id === initialView) ?? DEFAULT_VIEWS[0];
  const ranked = !serverResults && currentView.id === "custom" && !customApplied ? [] : rankedByView[currentView.id] ?? [];
  const resultCount = serverResults?.total ?? ranked.length;
  const pages = pageCount(resultCount, serverResults?.pageSize ?? DISCOVER_RESULTS_PAGE_SIZE);
  const currentPage = serverResults?.page ?? Math.min(page, pages);
  const shown = serverResults ? ranked : pageItems(ranked, currentPage, DISCOVER_RESULTS_PAGE_SIZE);
  const pageHref = (next: number) => `${discoverResultsHref(currentView.id, initialFilters)}&page=${next}`;
  const stageHref = filterPage ? filterHref(initialFilters) : fullResults ? pageHref(currentPage) : "/browse";
  const gate = noticeKind ?? (user ? "new_profile" : "sign_in");
  const guidance = {
    sign_in: { title: "Begin with a profile", href: `/login?next=${encodeURIComponent(stageHref)}`, label: "Sign in with Google" },
    new_profile: { title: "Begin with a profile", href: "/app/profiles/new?from=discover", label: "Create a profile" },
    choose_profile: { title: "Choose your profile", href: "/app", label: "Go to Home" },
    restricted: { title: "Discover is unavailable for this profile", href: ownerHref, label: "View your profile" },
  };

  const filterOnFeed = !fullResults && feedTab === "custom";
  const activeFeed = PREVIEW_VIEWS.find((item) => item.id === feedTab) ?? PREVIEW_VIEWS[0];
  const selectedCategory =
    fullResults && currentView.id !== "custom"
      ? (PREVIEW_VIEWS.find((item) => item.id === currentView.id) ?? activeFeed)
      : activeFeed;
  const feedNotes = rankedByView[activeFeed.id] ?? [];
  const feedCount = feedTabCount(activeFeed, feedNotes, feedInfo);
  const feedGate = viewNotes?.[activeFeed.id];
  const feedMore = feedHasMore(activeFeed, feedNotes, feedCount, feedGate);
  const filterSelected = filterPage || filterOnFeed || (fullResults && currentView.id === "custom");
  const showFilterPanel = filterPage || filterOnFeed;
  const panelLabel = filterSelected ? "Advanced filter" : fullResults ? currentView.label : activeFeed.label;
  const panelHint = showFilterPanel
    ? "Age, city, faith and more"
    : filterSelected && fullResults
      ? null
      : fullResults
        ? currentView.hint
        : activeFeed.hint;
  const panelId = filterSelected ? "filter" : fullResults ? currentView.id : activeFeed.id;
  const panelTone = filterSelected ? "filter" : panelId;
  const panelMeta = (() => {
    if (showFilterPanel) return null;
    if (fullResults && currentView.id === "custom") {
      return `${resultCount} ${resultCount === 1 ? "profile" : "profiles"} · ${browseFilterSummary(initialFilters)}`;
    }
    if (fullResults) {
      return `${resultCount} ${resultCount === 1 ? "profile" : "profiles"}`;
    }
    if (feedCount != null) {
      return `${feedCount} ${feedCount === 1 ? "profile" : "profiles"}`;
    }
    if (feedNotes.length) {
      return `${feedNotes.length} ${feedNotes.length === 1 ? "profile" : "profiles"}`;
    }
    return null;
  })();

  useEffect(() => {
    const tabId = filterSelected ? "discover-tab-filter" : `discover-tab-${panelId}`;
    const tab = document.getElementById(tabId);
    if (!tab || typeof tab.scrollIntoView !== "function") return;
    tab.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [panelId, filterSelected]);

  return (
    <DiscoverScrollport>
      <div className="sx-stage">
      <header className="sx-hero is-house">
        <div className="sx-hero-copy">
          <p className="sx-eyebrow">Search</p>
          <h1>{lookingFor ? `Find your ${lookingFor}` : "Find your match"}</h1>
          {user && !notice ? <DiscoverJourney /> : null}
        </div>
      </header>
      <OwnerGate line={ownerGate} href={ownerHref} />

      {error === "need_profile" ? (
        <p className="browse-flash is-warn">Create and activate a profile before sending interest.</p>
      ) : null}
      {error === "unavailable" ? (
        <p className="browse-flash is-warn">That profile is hidden or no longer available.</p>
      ) : null}

      <div className="sx-board">
        {notice ? (
          <div className={`${cardClass} browse-gate`}>
            <p className="browse-kicker">{gate === "sign_in" ? "Members only" : "Discover"}</p>
            <h2>{gate === "retry" ? "Couldn’t load matches" : guidance[gate].title}</h2>
            <p>{notice}</p>
            <div className="browse-panel-actions">
              {gate === "retry"
                ? (
                  stageHref.startsWith("/browse/results") || stageHref.startsWith("/browse/filter")
                    ? <HardNavLink href={stageHref} className={btnPrimary}>Try again</HardNavLink>
                    : <Link href={stageHref} className={btnPrimary} prefetch={false} scroll={false}>Try again</Link>
                )
                : <Link href={guidance[gate].href} className={btnPrimary}>{guidance[gate].label}</Link>}
              <Link href="/about?tab=help" className={btnGhost} scroll={false}>Contact support</Link>
            </div>
          </div>
        ) : (
          <section className="sx-discover-tabs" aria-label="Discover categories">
            <div className="sx-discover-stick">
              <div className="sx-discover-toolbar">
                <div className="sx-tabs is-3d" role="tablist" aria-label="Match categories">
                  {PREVIEW_VIEWS.map((item) => {
                    const notes = rankedByView[item.id] ?? [];
                    const count = fullResults && item.id === currentView.id
                      ? resultCount
                      : feedTabCount(item, notes, feedInfo);
                    const selected = !filterSelected && item.id === selectedCategory.id;
                    const countLabel =
                      count == null
                        ? ""
                        : ` · ${count} ${count === 1 ? "profile" : "profiles"}`;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        id={`discover-tab-${item.id}`}
                        aria-selected={selected}
                        aria-controls={`discover-panel-${item.id}`}
                        aria-label={`${item.label}${countLabel}. ${item.hint}`}
                        title={item.hint}
                        tabIndex={selected ? 0 : -1}
                        className={`sx-tab is-3d is-${item.id}${selected ? " is-on" : ""}`}
                        data-tone={item.id}
                        onClick={() => {
                          if (filterPage) {
                            window.location.assign(discoverFeedHref(item.id));
                            return;
                          }
                          if (fullResults) {
                            if (item.id === currentView.id) return;
                            window.location.assign(discoverResultsHref(item.id));
                            return;
                          }
                          setFeedTab(item.id);
                        }}
                      >
                        <span className="sx-tab-glow" aria-hidden />
                        <span className="sx-tab-copy">
                          <b>{item.short}</b>
                          <small className="sx-tab-hint">{item.hint}</small>
                        </span>
                        {count != null ? <em>{count}</em> : null}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="tab"
                    id="discover-tab-filter"
                    aria-selected={filterSelected}
                    aria-controls="discover-panel-filter"
                    aria-label="Advanced filter. Age, city, faith and more"
                    title="Age, city, faith and more"
                    tabIndex={filterSelected ? 0 : -1}
                    className={`sx-tab is-3d sx-tab-filter is-filter${filterSelected ? " is-on" : ""}`}
                    data-tone="filter"
                    onClick={() => {
                      if (fullResults) {
                        window.location.assign(filterHref(initialFilters));
                        return;
                      }
                      if (filterPage) return;
                      setFeedTab("custom");
                    }}
                  >
                    <span className="sx-tab-glow" aria-hidden />
                    <span className="sx-tab-copy">
                      <b>Filter</b>
                      <small className="sx-tab-hint">Age, city, faith and more</small>
                    </span>
                  </button>
                </div>
              </div>
              <header className={`sx-discover-context is-${panelTone}`} data-tone={panelTone}>
                <div className="sx-discover-context-copy">
                  <h2 id={`discover-context-${panelId}`}>{panelLabel}</h2>
                  {panelHint || panelMeta ? (
                    <p>
                      {panelHint}
                      {panelHint && panelMeta ? " · " : null}
                      {panelMeta}
                    </p>
                  ) : null}
                </div>
                {fullResults && currentView.id === "custom" && !showFilterPanel ? (
                  <HardNavLink className={btnGhost} href={filterHref(initialFilters)}>Edit filters</HardNavLink>
                ) : null}
              </header>
            </div>

            {showFilterPanel ? (
              <div
                className="sx-discover-panel"
                role="tabpanel"
                id="discover-panel-filter"
                aria-labelledby="discover-tab-filter"
              >
                <BrowseFilterDesk
                  key={filterHref(initialFilters)}
                  discover
                  searchAction="/browse/results"
                  filters={initialFilters}
                  religions={religions}
                  communities={communities}
                  fromProfile={fromProfile}
                />
              </div>
            ) : (
              <div
                key={panelId}
                className="sx-discover-panel"
                role="tabpanel"
                id={`discover-panel-${panelId}`}
                aria-labelledby={`discover-tab-${panelId}`}
                aria-live="polite"
              >
                {fullResults ? (
                  <>
                    {currentView.id !== "custom" && !viewNotes?.[currentView.id] ? (
                      <p className="sx-note">
                        Ranked from the newest eligible profiles (up to {DISCOVER_VIEW_ALL_CAP}).
                      </p>
                    ) : null}
                    {viewNotes?.[currentView.id] && shown.length ? <p className="sx-note">{viewNotes[currentView.id]}</p> : null}
                    {shown.length ? (
                      <ul className="sx-grid is-results-list">
                        {shown.map((note, index) => (
                          <BrowseCard
                            key={`${currentView.id}-${note.id}`}
                            note={serverResults
                              ? { ...note, href: withDiscoverResultsReturn(note.href, pageHref(currentPage)) }
                              : note}
                            priority={index < 3}
                          />
                        ))}
                      </ul>
                    ) : (
                      <div className="sx-empty">
                        <h3>{viewNotes?.[currentView.id] || emptyLine(
                          currentView.id,
                          houseCount,
                          currentView.id === "custom"
                            ? (serverResults ? browseFiltersActive(initialFilters) : customApplied)
                            : false,
                        )}</h3>
                      </div>
                    )}
                    {pages > 1 ? (
                      <nav className="sx-pager" aria-label="Search pages">
                        {currentPage > 1 ? (
                          serverResults
                            ? <HardNavLink className={btnGhost} href={pageHref(currentPage - 1)}>Previous</HardNavLink>
                            : <button type="button" className={btnGhost} onClick={() => setPage(currentPage - 1)}>Previous</button>
                        ) : (
                          <span />
                        )}
                        <p>Page {currentPage} of {pages}</p>
                        {currentPage < pages ? (
                          serverResults
                            ? <HardNavLink className={btnGhost} href={pageHref(currentPage + 1)}>Next</HardNavLink>
                            : <button type="button" className={btnGhost} onClick={() => setPage(currentPage + 1)}>Next</button>
                        ) : (
                          <span />
                        )}
                      </nav>
                    ) : null}
                  </>
                ) : (
                  <>
                    {feedMore ? (
                      <div className="sx-discover-actions">
                        <HardNavLink className="sx-view-all" href={discoverResultsHref(activeFeed.id)}>
                          View all{feedCount == null ? "" : ` ${feedCount}`} profiles <span aria-hidden>→</span>
                        </HardNavLink>
                      </div>
                    ) : null}
                    {feedGate && feedNotes.length ? <p className="sx-note">{feedGate}</p> : null}
                    {feedNotes.length ? (
                      <ul className="sx-grid is-results-list">
                        {feedNotes.map((note, index) => (
                          <BrowseCard key={`${activeFeed.id}-${note.id}`} note={note} priority={index < 3} />
                        ))}
                      </ul>
                    ) : (
                      <div className="sx-empty">
                        <h3>
                          {feedGate
                            || (feedMore
                              ? "No profiles in this preview. View all to check the full list."
                              : emptyLine(activeFeed.id, houseCount, false))}
                        </h3>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      </div>
    </DiscoverScrollport>
  );
}
