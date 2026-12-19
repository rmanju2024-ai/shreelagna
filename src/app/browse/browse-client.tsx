"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { type BrowseCardNote } from "@/app/browse/browse-card";
import { DiscoverScrollport } from "@/app/browse/discover-scrollport";
import { scrollDiscoverPortToTop } from "@/lib/ui/discover-scrollport";
import { browseFiltersActive, browseFilterSummary, type BrowseFilters } from "@/lib/match/browse-filters";
import { type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import { DISCOVER_EXACT_MAX_ROWS, DISCOVER_FEED_LIMIT, DISCOVER_PAGE_SIZE, type DiscoverFeedInfo, type DiscoverPageInfo } from "@/lib/match/browse-query";
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
import { profileOpenHref, withDiscoverResultsReturn } from "@/lib/ui/dismiss";
import { CategoryTabStrip } from "@/components/category-tab-strip";
import { OwnerGate } from "@/components/owner-gate";
import { DiscoverFilterModal, DiscoverJourney, DiscoverWaiting } from "@/app/browse/discover-parts";
import { DiscoverFeedPanel, DiscoverResultsPanel, DiscoverTabButtons } from "@/app/browse/discover-panels";
import { useDiscoverTabCounts, useFilterPanel, useRememberedFeedCounts } from "@/app/browse/browse-state";
import { ALL_VIEWS, filterHref, formatCount, notesFor, PREVIEW_VIEWS, profilesLabel, discoverResultsHref, discoverFeedHref, discoverFilterFeedHref } from "@/app/browse/browse-views";

/** Feed preview size — kept as an alias so existing tests stay stable. */
export const DISCOVER_PREVIEW_LIMIT = DISCOVER_FEED_LIMIT;
/** Results page size — alias of server constant for Desk Look and tests. */
export const DISCOVER_RESULTS_PAGE_SIZE = DISCOVER_PAGE_SIZE;
export { DISCOVER_ROW_WINDOW, discoverRowStart } from "@/lib/ui/row-window";
export { discoverFeedHref, discoverFilterFeedHref, discoverResultsHref };
export const ADVANCED_FILTER_HREF = "/browse?filter=1";
export type DiscoverNotice = "sign_in" | "new_profile" | "choose_profile" | "restricted" | "retry";

function feedHasMore(
  notes: BrowseCardNote[],
  count: number | undefined,
  gate: string | undefined,
  lowerBound: boolean,
): boolean {
  if (typeof count === "number") return count > notes.length || (lowerBound && notes.length >= DISCOVER_PREVIEW_LIMIT);
  // No authoritative total: only offer View all when the preview is full.
  // Fewer cards than the cap means we already listed everyone in this sample.
  if (gate || notes.length === 0) return false;
  return notes.length >= DISCOVER_PREVIEW_LIMIT;
}

export function BrowseClient({
  lookingFor,
  notice,
  noticeKind,
  noticeTitle = null,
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
  noticeTitle?: string | null;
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
  const mounted = useMounted();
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

  const rankedByView = useMemo(() => {
    const next = {} as Record<BrowseView, BrowseCardNote[]>;
    for (const key of Object.keys(lists) as BrowseView[]) {
      next[key] = notesFor(catalog, lists[key]);
    }
    return next;
  }, [catalog, lists]);

  // A server-paged tab holds one page, so its tab switches go to the server; the old in-app list holds everything.
  const softResults = fullResults && initialView !== "custom" && !serverResults?.paged;
  // The feed already carries exact counts when the database did the counting; no second round trip then.
  const feedCountsExact = feedInfo?.counts?.custom != null && !feedInfo.inexact?.length;
  const fetchedTabs = useDiscoverTabCounts(user && !notice && !feedCountsExact);
  const knownCounts = useMemo(() => {
    const merged = { ...feedInfo?.counts, ...fetchedTabs?.counts };
    // A page the database counted itself is the most exact number for its own tab.
    if (serverResults?.paged && serverResults.exact && initialView !== "custom") merged[initialView] = serverResults.total;
    return Object.keys(merged).length ? merged : undefined;
  }, [fetchedTabs, feedInfo, serverResults, initialView]);
  const rememberedCounts = useRememberedFeedCounts(knownCounts, softResults, rankedByView);

  const resultsSyncKey = `${fullResults}|${initialView}|${serverResults?.page ?? 1}`;
  const [seenResultsSync, setSeenResultsSync] = useState(resultsSyncKey);
  if (seenResultsSync !== resultsSyncKey) {
    setSeenResultsSync(resultsSyncKey);
    if (fullResults && initialView !== "custom") {
      setResultsTab(initialView);
      setPage(serverResults?.page ?? 1);
    }
  }

  const resultsKey = fullResults && !filterPage ? `${initialView}|${filterHref(initialFilters)}` : "";
  const { filterOpen, setFilterOpen } = useFilterPanel(Boolean(filterPage || startOnFilter), resultsKey);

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

  function onFilterApplied() {
    setFilterOpen(false);
    requestAnimationFrame(scrollDiscoverTop);
  }
  const [tapped, setTapped] = useState<BrowseView | null>(null);
  const [seenView, setSeenView] = useState(initialView);
  if (seenView !== initialView) {
    setSeenView(initialView);
    setTapped(null);
  }
  const currentView = ALL_VIEWS.find((item) => item.id === initialView) ?? ALL_VIEWS[0];
  const resultsView = ALL_VIEWS.find((item) => item.id === resultsTab) ?? currentView;
  const activeResultsView = softResults ? resultsView : currentView;
  const ranked = rankedByView[activeResultsView.id] ?? [];
  const pageSize = serverResults?.pageSize ?? DISCOVER_RESULTS_PAGE_SIZE;
  const resultCount = softResults ? ranked.length : (serverResults?.total ?? ranked.length);
  // Only the first 1,000 of a tab can be paged through; the count above it is still the real total.
  const browsable = serverResults?.browseCap ? Math.min(resultCount, serverResults.browseCap) : resultCount;
  const pages = pageCount(browsable, pageSize);
  const currentPage = softResults ? Math.min(page, pages) : (serverResults?.page ?? 1);
  const shown = softResults ? pageItems(ranked, currentPage, pageSize) : ranked;
  const pageHref = (next: number) => `${discoverResultsHref(activeResultsView.id, initialFilters)}&page=${next}`;
  const trail = softResults
    ? ranked.map((note) => withDiscoverResultsReturn(note.href, pageHref(currentPage)))
    : undefined;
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
  // View-all needs a true total from the server — preview length is not the catalogue size.
  const feedTotal = knownCounts?.[activeFeed.id];
  const lowerTabs = fetchedTabs ? fetchedTabs.inexact : feedInfo?.inexact;
  const feedTotalLower = Boolean(lowerTabs?.includes(activeFeed.id));
  const feedGate = viewNotes?.[activeFeed.id];
  const feedTrailIds = feedInfo?.trails?.[activeFeed.id];
  const feedTrail = feedTrailIds && feedTrailIds.length > feedNotes.length
    ? feedTrailIds.map((id) => profileOpenHref(id, "discover"))
    : undefined;
  const feedMore = feedHasMore(feedNotes, feedTotal, feedGate, feedTotalLower);
  const customResults = fullResults && currentView.id === "custom";
  const filtersOn = browseFiltersActive(initialFilters);
  const allOn = customResults;
  const filterTabOn = false;
  const allHref = discoverResultsHref("custom");
  const rescue = { allHref, clearHref: customResults && filtersOn ? allHref : undefined };
  const showFilterPanel = filterOpen;
  // Every tab reports the same way; a total is shown only when it is exact.
  const countIsExact = softResults
    ? !serverResults?.inexact?.includes(activeResultsView.id)
    : serverResults?.exact ? true
    : customResults ? resultCount < DISCOVER_EXACT_MAX_ROWS : currentPage >= pages;
  const rangeStart = (currentPage - 1) * pageSize + 1;
  const rangeLabel = `Showing ${rangeStart}–${rangeStart + shown.length   - 1}${countIsExact ? ` of ${
      profilesLabel(softResults || customResults || serverResults?.exact || currentPage >= pages ? resultCount : currentPage * pageSize)}` : ` of ${formatCount(resultCount)}+ profiles`}`;
  const capNote = serverResults?.browseCap && resultCount > serverResults.browseCap
    ? `Only the first ${formatCount(serverResults.browseCap)} can be paged through. Add a Filter to narrow down.`
    : null;
  const allCount = customResults && !filtersOn ? resultCount : knownCounts?.custom ?? rememberedCounts.custom;
  const allLowerBound = customResults && !filtersOn ? !countIsExact : Boolean(lowerTabs?.includes("custom"));
  const panelId = fullResults ? activeResultsView.id : activeFeed.id;
  const panelTone = panelId;
  const panelLead = (() => {
    if (customResults) {
      return filtersOn ? browseFilterSummary(initialFilters) : "Everyone eligible";
    }
    if (fullResults) return activeResultsView.hint;
    return activeFeed.hint;
  })();
  const showEditFilters = true;

  const router = useRouter();
  const tabAllOn = tapped ? tapped === "custom" : allOn;
  const [navPending, startNav] = useTransition();
  // What the member just asked for, so the wait can say it ("Loading All profiles…"). Only shown while navPending.
  const [waitLabel, setWaitLabel] = useState("profiles");
  const waiting = navPending ? waitLabel : null;

  /** Opens another page of Discover from the server and shows the wait at once, until the list arrives. */
  function goTo(href: string, label: string) {
    setWaitLabel(label);
    startNav(() => router.push(href, { scroll: false }));
  }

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
      setTapped(itemId);
      goTo(
        currentView.id === "custom" ? discoverFeedHref(itemId) : discoverResultsHref(itemId),
        ALL_VIEWS.find((item) => item.id === itemId)?.label ?? "profiles",
      );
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
    setTapped("custom");
    goTo(allHref, "All profiles");
  }

  function openFilterTab() {
    setFilterOpen(true);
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
              <h2>{gate === "retry" ? "Couldn’t load matches" : noticeTitle ?? guidance[gate].title}</h2>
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
                    scrollbar
                    activeId={filterTabOn ? "discover-tab-filter" : tabAllOn ? "discover-tab-all" : `discover-tab-${tapped ?? selectedCategory.id}`}
                  >
                    <DiscoverTabButtons
                      rankedByView={rankedByView}
                      softResults={Boolean(softResults)}
                      activeViewId={activeResultsView.id}
                      resultCount={resultCount}
                      feedCounts={knownCounts}
                      rememberedCounts={rememberedCounts}
                      inexact={serverResults?.inexact ?? lowerTabs}
                      allCount={allCount}
                      allLowerBound={allLowerBound}
                      filterTabOn={filterTabOn}
                      tapped={tapped}
                      allOn={allOn}
                      tabAllOn={tabAllOn}
                      selectedId={selectedCategory.id}
                      onOpenCategory={openCategory}
                      onOpenAll={openAll}
                    />
                  </CategoryTabStrip>
                </div>
                {waiting ? <div className="sx-progress" aria-hidden /> : null}
              </div>
              {/* The description scrolls away; only the tab bar stays, and it hides while you scroll down. */}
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

              {showFilterPanel && mounted ? createPortal(
                <DiscoverFilterModal
                  key={filterHref(initialFilters)}
                  filters={initialFilters}
                  religions={religions}
                  communities={communities}
                  fromProfile={fromProfile}
                  onApplied={onFilterApplied}
                  onClose={() => setFilterOpen(false)}
                />,
                document.body,
              ) : null}
              {(
                <div
                  key={panelId}
                  className="sx-discover-panel"
                  role="tabpanel"
                  id={`discover-panel-${panelId}`}
                  aria-labelledby={`discover-tab-${panelId}`}
                  aria-describedby={`discover-context-${panelId}`}
                  aria-live="polite"
                  aria-busy={waiting ? true : undefined}
                >
                  {waiting ? <DiscoverWaiting label={waiting} /> : null}
                  {fullResults ? (
                    <DiscoverResultsPanel
                      view={activeResultsView}
                      viewNote={viewNotes?.[activeResultsView.id]}
                      shown={shown}
                      rangeLabel={rangeLabel}
                      linkReturn={Boolean(serverResults || softResults)}
                      pageHref={pageHref}
                      currentPage={currentPage}
                      pages={pages}
                      trail={trail}
                      houseCount={houseCount}
                      filtersOn={filtersOn}
                      rescue={rescue}
                      allHref={allHref}
                      pending={navPending}
                      onGo={goTo}
                      capNote={capNote}
                      onStep={softResults ? (next) => {
                        setPage(next);
                        syncResultsUrl(activeResultsView.id, next);
                      } : undefined}
                    />
                  ) : (
                    <DiscoverFeedPanel
                      activeFeed={activeFeed}
                      feedNotes={feedNotes}
                      feedTotal={feedTotal}
                      feedTotalLower={feedTotalLower}
                      feedGate={feedGate}
                      feedMore={feedMore}
                      feedTrail={feedTrail}
                      houseCount={houseCount}
                      pageSize={pageSize}
                      rescue={rescue}
                      allHref={allHref}
                      pending={navPending}
                      onGo={goTo}
                    />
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
