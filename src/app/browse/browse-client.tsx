"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type FocusEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { DiscoverScrollport } from "@/app/browse/discover-scrollport";
import { scrollDiscoverPortToTop } from "@/lib/ui/discover-scrollport";
import {
  browseFiltersActive,
  browseFilterSummary,
  EMPTY_BROWSE_FILTERS,
  type BrowseFilters,
} from "@/lib/match/browse-filters";
import { type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import {
  DISCOVER_FEED_COUNTS_KEY,
  discoverCategoryTab,
  discoverCountsFromLengths,
  mergeDiscoverFeedCounts,
  readDiscoverFeedCounts,
  writeDiscoverFeedCounts,
  type DiscoverFeedCounts,
} from "@/lib/match/discover-feed-counts";
import {
  DISCOVER_FEED_LIMIT,
  DISCOVER_PAGE_SIZE,
  DISCOVER_VIEW_ALL_CAP,
  type DiscoverFeedInfo,
  type DiscoverPageInfo,
} from "@/lib/match/browse-query";
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
import { withDiscoverResultsReturn } from "@/lib/ui/dismiss";
import { CategoryTabStrip } from "@/components/category-tab-strip";
import { NavGlyph } from "@/components/nav-icons";
import { OwnerGate } from "@/components/owner-gate";

/** Feed preview size — kept as an alias so existing tests stay stable. */
export const DISCOVER_PREVIEW_LIMIT = DISCOVER_FEED_LIMIT;
/** Results page size — alias of server constant for Desk Look and tests. */
export const DISCOVER_RESULTS_PAGE_SIZE = DISCOVER_PAGE_SIZE;
export { DISCOVER_ROW_WINDOW, discoverRowStart } from "@/lib/ui/row-window";
export const ADVANCED_FILTER_HREF = "/browse?filter=1";
export type DiscoverNotice = "sign_in" | "new_profile" | "choose_profile" | "restricted" | "retry";

type ViewItem = {
  id: BrowseView;
  label: string;
  short: string;
  hint: string;
  emptyTitle: string;
  emptyLead: string;
};

const ALL_VIEWS: ViewItem[] = [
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
    label: "Kundali match",
    short: "Kundali",
    hint: "Kundali score 18 of 36 or more.",
    emptyTitle: "No Kundali matches yet",
    emptyLead: "Needs a score of 18+. Try Smart picks.",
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

const PREVIEW_VIEWS = ALL_VIEWS.filter((item) => item.id !== "custom");

function viewMeta(id: BrowseView): ViewItem {
  return ALL_VIEWS.find((item) => item.id === id) ?? ALL_VIEWS[0];
}

function profilesLabel(count: number, more = false) {
  return `${count}${more ? "+" : ""} ${count === 1 && !more ? "profile" : "profiles"}`;
}

function emptyCopy(view: BrowseView, houseCount: number, filtered: boolean): { title: string; lead: string } {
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

function DiscoverLaneEmpty({
  title,
  lead,
  rescue,
}: {
  title: string;
  lead: string;
  rescue?: { allHref: string; clearHref?: string };
}) {
  return (
    <div className="sx-empty discover-lane-empty" role="status">
      <span aria-hidden>✦</span>
      <div>
        <h3>{title}</h3>
        <p>{lead}</p>
        {rescue ? (
          <div className="sx-discover-actions">
            <Link className="sx-view-all" href={rescue.allHref} prefetch scroll={false}>
              Show all profiles <span aria-hidden>→</span>
            </Link>
            {rescue.clearHref ? (
              <Link className={btnGhost} href={rescue.clearHref} scroll={false}>Clear filters</Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** End-of-list nudge so a profile outside every category is still one tap away. */
function DiscoverAllNudge({ label, href }: { label: string; href: string }) {
  return (
    <div className="sx-discover-actions">
      <Link className="sx-view-all" href={href} prefetch scroll={false}>
        That’s all in {label}. Browse all profiles <span aria-hidden>→</span>
      </Link>
    </div>
  );
}

function notesFor(catalog: Record<string, BrowseCardNote>, rows: BrowseScoreRow[] | undefined): BrowseCardNote[] {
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

function filterHref(filters: BrowseFilters) {
  const search = new URLSearchParams(discoverResultsHref("custom", filters).split("?")[1] ?? "");
  search.delete("all");
  search.delete("view");
  search.set("filter", "1");
  return `/browse?${search}`;
}

const JOURNEY_LINKS = [
  {
    href: "/app/shortlist",
    icon: "shortlist",
    tip: "Shortlist — saved to revisit",
  },
  {
    href: "/app/blocked",
    icon: "block",
    tip: "Blocklist — hidden from Discover",
  },
] as const;

type JourneyTip = {
  text: string;
  left: number;
  top: number;
  place: "above" | "below";
};

function DiscoverJourney() {
  const [mounted, setMounted] = useState(false);
  const [tip, setTip] = useState<JourneyTip | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!tip) return;
    const clear = () => setTip(null);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [tip]);

  function showTip(el: HTMLElement, text: string) {
    const r = el.getBoundingClientRect();
    const gap = 8;
    const place: JourneyTip["place"] = r.top > 56 ? "above" : "below";
    setTip({
      text,
      left: Math.min(Math.max(12, r.right), window.innerWidth - 12),
      top: place === "above" ? r.top - gap : r.bottom + gap,
      place,
    });
  }

  function onEnter(event: MouseEvent<HTMLAnchorElement> | FocusEvent<HTMLAnchorElement>, text: string) {
    showTip(event.currentTarget, text);
  }

  return (
    <>
      <nav className="sx-journey" aria-label="Your Discover journey">
        {JOURNEY_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="sx-journey-ico"
            aria-label={item.tip}
            aria-describedby={tip?.text === item.tip ? "sx-journey-tip-live" : undefined}
            onMouseEnter={(event) => onEnter(event, item.tip)}
            onMouseLeave={() => setTip(null)}
            onFocus={(event) => onEnter(event, item.tip)}
            onBlur={() => setTip(null)}
          >
            <NavGlyph name={item.icon} />
          </Link>
        ))}
      </nav>
      {mounted && tip
        ? createPortal(
            <span
              id="sx-journey-tip-live"
              role="tooltip"
              className={`sx-journey-tip is-portal is-${tip.place}`}
              style={{ left: tip.left, top: tip.top }}
            >
              {tip.text}
            </span>,
            document.body,
          )
        : null}
    </>
  );
}

function feedHasMore(
  notes: BrowseCardNote[],
  count: number | undefined,
  gate: string | undefined,
): boolean {
  if (typeof count === "number") return count > notes.length;
  // No authoritative total: only offer View all when the preview is full.
  // Fewer cards than the cap means we already listed everyone in this sample.
  if (gate || notes.length === 0) return false;
  return notes.length >= DISCOVER_PREVIEW_LIMIT;
}

function readStoredFeedCounts(): DiscoverFeedCounts {
  try {
    return readDiscoverFeedCounts(sessionStorage.getItem(DISCOVER_FEED_COUNTS_KEY));
  } catch {
    return {};
  }
}

function storeFeedCounts(counts: DiscoverFeedCounts) {
  try {
    sessionStorage.setItem(DISCOVER_FEED_COUNTS_KEY, writeDiscoverFeedCounts(counts));
  } catch {
    /* private mode */
  }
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
  startOnFilter = false,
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
  /** Open the in-feed Advanced Filter panel without dropping category lists. */
  startOnFilter?: boolean;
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
  const startingFeed: BrowseView =
    filterPage || startOnFilter || initialView === "custom"
      ? "custom"
      : PREVIEW_VIEWS.some((item) => item.id === initialView)
        ? initialView
        : "smart";
  const [filterOpen, setFilterOpen] = useState(filterPage || startOnFilter);
  const [feedTab, setFeedTab] = useState<BrowseView>(startingFeed);
  const [shownStartingFeed, setShownStartingFeed] = useState(startingFeed);
  if (shownStartingFeed !== startingFeed) {
    setShownStartingFeed(startingFeed);
    setFeedTab(startingFeed);
  }
  const [resultsTab, setResultsTab] = useState<BrowseView>(
    PREVIEW_VIEWS.some((item) => item.id === initialView) ? initialView : "smart",
  );
  const [page, setPage] = useState(serverResults?.page ?? 1);
  const [rememberedCounts, setRememberedCounts] = useState<DiscoverFeedCounts>(readStoredFeedCounts);

  const rankedByView = useMemo(() => {
    const next = {} as Record<BrowseView, BrowseCardNote[]>;
    for (const key of Object.keys(lists) as BrowseView[]) {
      next[key] = notesFor(catalog, lists[key]);
    }
    return next;
  }, [catalog, lists]);

  const softResults = fullResults && initialView !== "custom";

  useEffect(() => {
    // Persist real totals only — never freeze a feed preview length as the category total.
    const fromSoftResults = softResults
      ? discoverCountsFromLengths((view) => rankedByView[view]?.length ?? 0)
      : {};
    const patch = mergeDiscoverFeedCounts(feedInfo?.counts ?? {}, fromSoftResults);
    if (!Object.keys(patch).length) return;
    setRememberedCounts((prev) => {
      const next = mergeDiscoverFeedCounts(prev, patch);
      storeFeedCounts(next);
      return next;
    });
  }, [feedInfo, rankedByView, softResults]);

  useEffect(() => {
    if (!fullResults || initialView === "custom") return;
    setResultsTab(initialView);
    setPage(serverResults?.page ?? 1);
  }, [fullResults, initialView, serverResults?.page]);

  useEffect(() => {
    if (filterPage || startOnFilter) setFilterOpen(true);
  }, [filterPage, startOnFilter]);

  // Applying a filter navigates to new results; close the panel so they are shown.
  const resultsKey = fullResults && !filterPage ? `${initialView}|${filterHref(initialFilters)}` : "";
  const [shownResultsKey, setShownResultsKey] = useState(resultsKey);
  if (shownResultsKey !== resultsKey) {
    setShownResultsKey(resultsKey);
    if (resultsKey) setFilterOpen(false);
  }

  const houseCount = feedInfo?.sampled ?? notesFor(catalog, lists.custom).length;
  const firstResultsKey = useRef(resultsKey);
  function scrollDiscoverTop() {
    scrollDiscoverPortToTop();
    requestAnimationFrame(scrollDiscoverPortToTop);
    window.setTimeout(scrollDiscoverPortToTop, 120);
  }
  useEffect(() => {
    if (!resultsKey || firstResultsKey.current === resultsKey) return;
    firstResultsKey.current = resultsKey;
    scrollDiscoverTop();
  }, [resultsKey]);

  // Re-applying identical filters keeps the same results, so show them right away.
  function onFilterApplied(href: string) {
    if (typeof window === "undefined" || href !== `${window.location.pathname}${window.location.search}`) return;
    setFilterOpen(false);
    requestAnimationFrame(scrollDiscoverTop);
  }
  const currentView = ALL_VIEWS.find((item) => item.id === initialView) ?? ALL_VIEWS[0];
  const resultsView = ALL_VIEWS.find((item) => item.id === resultsTab) ?? currentView;
  const activeResultsView = softResults ? resultsView : currentView;
  const ranked = rankedByView[activeResultsView.id] ?? [];
  const pageSize = serverResults?.pageSize ?? DISCOVER_RESULTS_PAGE_SIZE;
  const resultCount = softResults ? ranked.length : (serverResults?.total ?? ranked.length);
  const pages = pageCount(resultCount, pageSize);
  const currentPage = softResults ? Math.min(page, pages) : (serverResults?.page ?? 1);
  const shown = softResults ? pageItems(ranked, currentPage, pageSize) : ranked;
  const pageHref = (next: number) => `${discoverResultsHref(activeResultsView.id, initialFilters)}&page=${next}`;
  const stageHref = filterPage ? filterHref(initialFilters) : fullResults ? pageHref(currentPage) : "/browse";
  const gate = noticeKind ?? (user ? "new_profile" : "sign_in");
  const guidance = {
    sign_in: { title: "Begin with a profile", href: `/login?next=${encodeURIComponent(stageHref)}`, label: "Sign in with Google" },
    new_profile: { title: "Begin with a profile", href: "/app/profiles/new?from=discover", label: "Create a profile" },
    choose_profile: { title: "Choose your profile", href: "/app", label: "Go to Home" },
    restricted: { title: "Discover is unavailable for this profile", href: ownerHref, label: "View your profile" },
  };

  const activeFeed = PREVIEW_VIEWS.find((item) => item.id === feedTab) ?? PREVIEW_VIEWS[0];
  const selectedCategory =
    softResults
      ? (PREVIEW_VIEWS.find((item) => item.id === resultsTab) ?? activeFeed)
      : fullResults && currentView.id !== "custom"
        ? (PREVIEW_VIEWS.find((item) => item.id === currentView.id) ?? activeFeed)
        : activeFeed;
  const feedNotes = rankedByView[activeFeed.id] ?? [];
  // View-all needs a true total from the server map — preview length is not the catalogue size.
  const feedTotal = typeof feedInfo?.counts?.[activeFeed.id] === "number"
    ? feedInfo.counts[activeFeed.id]
    : undefined;
  const feedGate = viewNotes?.[activeFeed.id];
  const feedMore = feedHasMore(feedNotes, feedTotal, feedGate);
  const filterSelected = filterOpen;
  const customResults = fullResults && currentView.id === "custom";
  const filtersOn = browseFiltersActive(initialFilters);
  const allOn = !filterOpen && customResults && !filtersOn;
  const filterTabOn = filterOpen || (customResults && filtersOn);
  const allHref = discoverResultsHref("custom");
  const rescue = { allHref, clearHref: customResults && filtersOn ? allHref : undefined };
  const showFilterPanel = filterOpen;
  // Every tab reports the same way; a trailing "+" means the count is a lower bound.
  const countIsExact = softResults
    ? !serverResults?.inexact?.includes(activeResultsView.id)
    : currentPage >= pages;
  const rangeStart = (currentPage - 1) * pageSize + 1;
  const rangeLabel = `Showing ${rangeStart}–${rangeStart + shown.length - 1} of ${
    profilesLabel(softResults || currentPage >= pages ? resultCount : currentPage * pageSize, !countIsExact)}`;
  const panelId = filterSelected ? "filter" : fullResults ? activeResultsView.id : activeFeed.id;
  const panelTone = filterSelected ? "filter" : panelId;
  const panelLead = (() => {
    if (showFilterPanel) return viewMeta("custom").hint;
    if (customResults) {
      return filtersOn ? browseFilterSummary(initialFilters) : "Everyone eligible";
    }
    if (fullResults) return activeResultsView.hint;
    return activeFeed.hint;
  })();
  const showEditFilters = !showFilterPanel;

  const router = useRouter();
  const [, startNav] = useTransition();

  useEffect(() => {
    const tabId = filterTabOn ? "discover-tab-filter" : allOn ? "discover-tab-all" : `discover-tab-${panelId}`;
    const tab = document.getElementById(tabId);
    if (!tab || typeof tab.scrollIntoView !== "function") return;
    tab.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [panelId, filterTabOn, allOn]);

  function syncResultsUrl(view: BrowseView, nextPage = 1) {
    if (typeof window === "undefined") return;
    const href = nextPage > 1 ? `${discoverResultsHref(view)}&page=${nextPage}` : discoverResultsHref(view);
    window.history.replaceState(window.history.state, "", href);
  }

  function openCategory(itemId: BrowseView) {
    setFilterOpen(false);
    if (softResults) {
      if (itemId === resultsTab && !filterOpen) return;
      setResultsTab(itemId);
      setPage(1);
      syncResultsUrl(itemId, 1);
      return;
    }
    if (fullResults) {
      setFeedTab(itemId);
      startNav(() => router.push(
        currentView.id === "custom" ? discoverFeedHref(itemId) : discoverResultsHref(itemId),
      ));
      return;
    }
    setFeedTab(itemId);
    if (typeof window !== "undefined") {
      window.history.replaceState(window.history.state, "", discoverFeedHref(itemId));
    }
  }

  function openAll() {
    if (allOn) return;
    setFilterOpen(false);
    setFeedTab("custom");
    startNav(() => router.push(allHref));
  }

  function openFilterTab() {
    setFilterOpen(true);
    setFeedTab("custom");
    if (typeof window !== "undefined" && !fullResults) {
      window.history.replaceState(window.history.state, "", discoverFilterFeedHref());
    }
  }

  return (
    <DiscoverScrollport>
      <div className="sx-stage">
        <header className="sx-hero is-house is-thin">
          <div className="sx-hero-copy">
            <h1>{lookingFor ? `Find your ${lookingFor}` : "Find your match"}</h1>
          </div>
          {user && !notice ? <DiscoverJourney /> : null}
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
                {gate === "retry" ? (
                    <Link href={stageHref} className={btnPrimary} prefetch scroll={false}>Try again</Link>
                ) : (
                  <Link href={guidance[gate].href} className={btnPrimary}>{guidance[gate].label}</Link>
                )}
                <Link href="/app/help?tab=help" className={btnGhost} scroll={false}>Contact support</Link>
              </div>
            </div>
          ) : (
            <section className="sx-discover-tabs" aria-label="Discover categories">
              <div className="sx-discover-stick">
                <div className="sx-discover-toolbar">
                  <CategoryTabStrip
                    label="Match categories"
                    activeId={filterTabOn ? "discover-tab-filter" : allOn ? "discover-tab-all" : `discover-tab-${selectedCategory.id}`}
                  >
                    {PREVIEW_VIEWS.map((item) => {
                      const notes = rankedByView[item.id] ?? [];
                      const tab = discoverCategoryTab({
                        fullResults: softResults,
                        activeView: activeResultsView.id,
                        itemId: item.id,
                        resultCount,
                        notesLength: notes.length,
                        feedCounts: feedInfo?.counts,
                        rememberedCounts,
                      });
                      const count = tab.count;
                      const lowerBound = tab.preview || (softResults && Boolean(serverResults?.inexact?.includes(item.id)));
                      const plus = count != null && lowerBound ? "+" : "";
                      const selected = !filterTabOn && !allOn && item.id === selectedCategory.id;
                      const countLabel =
                        count == null ? "" : ` · ${count}${plus} ${count === 1 && !plus ? "profile" : "profiles"}`;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          id={`discover-tab-${item.id}`}
                          data-tab-id={`discover-tab-${item.id}`}
                          aria-selected={selected}
                          aria-controls={`discover-panel-${item.id}`}
                          aria-label={`${item.label}${countLabel}. ${item.hint}`}
                          tabIndex={selected ? 0 : -1}
                          className={`sx-tab is-3d is-${item.id}${selected ? " is-on" : ""}`}
                          data-tone={item.id}
                          onClick={() => openCategory(item.id)}
                        >
                          <span className="sx-tab-glow" aria-hidden />
                          <span className="sx-tab-copy">
                            <b>{item.label}</b>
                          </span>
                          {count != null ? <em>{count}{plus}</em> : null}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      role="tab"
                      id="discover-tab-all"
                      data-tab-id="discover-tab-all"
                      aria-selected={allOn}
                      aria-controls="discover-panel-custom"
                      aria-label="All profiles. Everyone eligible."
                      tabIndex={allOn ? 0 : -1}
                      className={`sx-tab is-3d is-smart${allOn ? " is-on" : ""}`}
                      data-tone="smart"
                      onClick={openAll}
                    >
                      <span className="sx-tab-glow" aria-hidden />
                      <span className="sx-tab-copy">
                        <b>All profiles</b>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      id="discover-tab-filter"
                      data-tab-id="discover-tab-filter"
                      aria-selected={filterTabOn}
                      aria-controls="discover-panel-filter"
                      aria-label={`Advanced filter. ${viewMeta("custom").hint}`}
                      tabIndex={filterTabOn ? 0 : -1}
                      className={`sx-tab is-3d sx-tab-filter is-filter${filterTabOn ? " is-on" : ""}`}
                      data-tone="filter"
                      onClick={openFilterTab}
                    >
                      <span className="sx-tab-glow" aria-hidden />
                      <span className="sx-tab-copy">
                        <b>Advanced filter</b>
                      </span>
                    </button>
                  </CategoryTabStrip>
                </div>
                <div className={`discover-lane-lead-row is-${panelTone}`} data-tone={panelTone}>
                  <p className={`discover-lane-lead is-${panelTone}`} id={`discover-context-${panelId}`}>
                    {panelLead}
                  </p>
                  {showEditFilters ? (
                    <button type="button" className={btnGhost} onClick={openFilterTab}>
                      {filtersOn ? "Edit filters" : "Filter"}
                    </button>
                  ) : null}
                </div>
              </div>

              {showFilterPanel ? (
                <div
                  className="sx-discover-panel"
                  role="tabpanel"
                  id="discover-panel-filter"
                  aria-labelledby="discover-tab-filter"
                  aria-describedby="discover-context-filter"
                >
                  <BrowseFilterDesk
                    key={filterHref(initialFilters)}
                    discover
                    searchAction="/browse"
                    filters={initialFilters}
                    religions={religions}
                    communities={communities}
                    fromProfile={fromProfile}
                    onApplied={onFilterApplied}
                  />
                </div>
              ) : (
                <div
                  key={panelId}
                  className="sx-discover-panel"
                  role="tabpanel"
                  id={`discover-panel-${panelId}`}
                  aria-labelledby={`discover-tab-${panelId}`}
                  aria-describedby={`discover-context-${panelId}`}
                  aria-live="polite"
                >
                  {fullResults ? (
                    <>
                      {activeResultsView.id !== "custom" && !viewNotes?.[activeResultsView.id] ? (
                        <p className="sx-note">
                          Ranked from the newest eligible profiles (up to {DISCOVER_VIEW_ALL_CAP}).
                        </p>
                      ) : null}
                      {viewNotes?.[activeResultsView.id] && shown.length ? (
                        <p className="sx-note">{viewNotes[activeResultsView.id]}</p>
                      ) : null}
                      {shown.length ? (
                        <p className="sx-note" data-testid="discover-range">{rangeLabel}</p>
                      ) : null}
                      {shown.length ? (
                        <ul className="sx-grid is-results-list">
                          {shown.map((note, index) => (
                            <BrowseCard
                              key={`${activeResultsView.id}-${note.id}`}
                              note={serverResults || softResults
                                ? { ...note, href: withDiscoverResultsReturn(note.href, pageHref(currentPage)) }
                                : note}
                              priority={index < 3}
                            />
                          ))}
                        </ul>
                      ) : viewNotes?.[activeResultsView.id] ? (
                        <DiscoverLaneEmpty title="Nothing in this list" lead={viewNotes[activeResultsView.id]!} />
                      ) : (
                        <DiscoverLaneEmpty
                          {...emptyCopy(
                            activeResultsView.id,
                            houseCount,
                            activeResultsView.id === "custom" && filtersOn,
                          )}
                          rescue={activeResultsView.id === "custom" && !filtersOn ? undefined : rescue}
                        />
                      )}
                      {shown.length && currentPage >= pages && activeResultsView.id !== "custom" ? (
                        <DiscoverAllNudge label={activeResultsView.label} href={allHref} />
                      ) : null}
                      {pages > 1 ? (
                        <nav className="sx-pager" aria-label="Search pages">
                          {currentPage > 1 ? (
                            softResults ? (
                              <button
                                type="button"
                                className={btnGhost}
                                onClick={() => {
                                  const next = currentPage - 1;
                                  setPage(next);
                                  syncResultsUrl(activeResultsView.id, next);
                                }}
                              >
                                Previous
                              </button>
                            ) : (
                              <Link className={btnGhost} href={pageHref(currentPage - 1)} prefetch scroll={false}>Previous</Link>
                            )
                          ) : (
                            <span />
                          )}
                          <p>Page {currentPage} of {pages}</p>
                          {currentPage < pages ? (
                            softResults ? (
                              <button
                                type="button"
                                className={btnGhost}
                                onClick={() => {
                                  const next = currentPage + 1;
                                  setPage(next);
                                  syncResultsUrl(activeResultsView.id, next);
                                }}
                              >
                                Next
                              </button>
                            ) : (
                              <Link className={btnGhost} href={pageHref(currentPage + 1)} prefetch scroll={false}>Next</Link>
                            )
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
                          <Link className="sx-view-all" href={discoverResultsHref(activeFeed.id)} prefetch scroll={false}>
                            View all{feedTotal == null ? "" : ` ${feedTotal}`} profiles <span aria-hidden>→</span>
                          </Link>
                        </div>
                      ) : null}
                      {feedGate && feedNotes.length ? <p className="sx-note">{feedGate}</p> : null}
                      {feedNotes.length ? (
                        <p className="sx-note" data-testid="discover-range">
                          {`Showing 1–${feedNotes.length} of ${feedTotal == null ? `${feedNotes.length}+` : feedTotal} profiles`}
                        </p>
                      ) : null}
                      {feedNotes.length ? (
                        <ul className="sx-grid is-results-list">
                          {feedNotes.map((note, index) => (
                            <BrowseCard key={`${activeFeed.id}-${note.id}`} note={note} priority={index < 3} />
                          ))}
                        </ul>
                      ) : feedGate ? (
                        <DiscoverLaneEmpty title="Nothing in this preview" lead={feedGate} />
                      ) : feedMore ? (
                        <DiscoverLaneEmpty
                          title="Preview is empty"
                          lead="Open View all for the full list."
                        />
                      ) : (
                        <DiscoverLaneEmpty {...emptyCopy(activeFeed.id, houseCount, false)} rescue={rescue} />
                      )}
                      {feedNotes.length && !feedMore && activeFeed.id !== "custom" ? (
                        <DiscoverAllNudge label={activeFeed.label} href={allHref} />
                      ) : null}
                      {feedNotes.length && feedMore ? (
                        <nav className="sx-pager" aria-label="Search pages">
                          <span />
                          <p>Page 1{feedTotal == null ? "" : ` of ${pageCount(feedTotal, pageSize)}`}</p>
                          <Link className={btnGhost} href={`${discoverResultsHref(activeFeed.id)}&page=2`} prefetch scroll={false}>Next</Link>
                        </nav>
                      ) : null}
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
