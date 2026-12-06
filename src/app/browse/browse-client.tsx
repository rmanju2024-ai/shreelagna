"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { EMPTY_BROWSE_FILTERS, profileFitsBrowse, type BrowseFilters } from "@/lib/match/browse-filters";
import { type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import type { DiscoverFeedInfo, DiscoverPageInfo } from "@/lib/match/browse-query";
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
import { withDiscoverResultsReturn } from "@/lib/ui/dismiss";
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
    hint: "Suggestions based on stated preferences",
    empty: "No matching profiles here yet",
  },
  { id: "kundali", label: "Kundali match", short: "Kundali", hint: "18 or more of 36", empty: "No kundali matches here yet" },
];

const EXTRA_VIEWS: ViewItem[] = [
  { id: "nearby", label: "Nearby", short: "Nearby", hint: "Within 100 km, or by region when your city isn’t set", empty: "No nearby profiles yet" },
  { id: "community", label: "Same community", short: "Same community", hint: "Your community", empty: "No one from your community yet" },
  { id: "custom", label: "Advanced filter", short: "Advanced filter", hint: "Age, city, community", empty: "No profiles match these choices" },
];

const ALL_VIEWS = [...DEFAULT_VIEWS, ...EXTRA_VIEWS];
const PREVIEW_VIEWS = ALL_VIEWS.filter((item) => item.id !== "custom");
export const DISCOVER_PREVIEW_LIMIT = 10;
export const DISCOVER_ROW_WINDOW = 4;
export const DISCOVER_RESULTS_PAGE_SIZE = 10;
export const ADVANCED_FILTER_HREF = "/browse/filter";
export type DiscoverNotice = "sign_in" | "new_profile" | "choose_profile" | "restricted" | "retry";
const SWIPE_LAYOUT = "(max-width: 639px)";

function subscribeToSwipeLayout(onChange: () => void) {
  const media = window.matchMedia?.(SWIPE_LAYOUT);
  media?.addEventListener?.("change", onChange);
  return () => media?.removeEventListener?.("change", onChange);
}

function swipeLayout() {
  return window.matchMedia?.(SWIPE_LAYOUT)?.matches ?? false;
}

function desktopLayout() {
  return false;
}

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
      : "Choose filters, then tap Apply to see profiles.";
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
    out.push(row.score ? { ...card, score: row.score } : card);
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

function RowArrow({
  label,
  direction,
  disabled,
  onClick,
}: {
  label: string;
  direction: "left" | "right";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`sx-row-arrow is-${direction}`}
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
    >
      {direction === "left" ? "‹" : "›"}
    </button>
  );
}

function FeedBanner({
  id,
  label,
  meaning,
  count,
}: {
  id: string;
  label: string;
  meaning: string;
  count?: number;
}) {
  return (
    <div className="sx-3d-banner">
      <span className="sx-star is-a" aria-hidden>✦</span>
      <span className="sx-star is-b" aria-hidden>✧</span>
      <span className="sx-star is-c" aria-hidden>✦</span>
      <div className="sx-3d-copy">
        <h2 id={id}>{label}</h2>
        <p>{meaning}</p>
      </div>
      {count != null ? <small>{count} {count === 1 ? "profile" : "profiles"}</small> : null}
    </div>
  );
}

function CategoryRow({
  item,
  notes,
  count,
  hasMore,
  gate,
  houseCount,
}: {
  item: ViewItem;
  notes: BrowseCardNote[];
  count?: number;
  hasMore: boolean;
  gate?: string;
  houseCount: number;
}) {
  const [start, setStart] = useState(0);
  const mobile = useSyncExternalStore(subscribeToSwipeLayout, swipeLayout, desktopLayout);
  const preview = notes.slice(0, DISCOVER_PREVIEW_LIMIT);
  const windowSize = Math.min(DISCOVER_ROW_WINDOW, Math.max(preview.length, 1));
  const offset = mobile ? 0 : Math.min(start, Math.max(0, preview.length - windowSize));
  const shown = mobile ? preview : preview.slice(offset, offset + windowSize);
  const canPrev = offset > 0;
  const canNext = offset + windowSize < preview.length;
  const move = (delta: number) => setStart((current) => discoverRowStart(current, delta, preview.length, windowSize));
  return (
    <section className="sx-feed-row" aria-labelledby={`discover-${item.id}`}>
      <header className="sx-feed-head">
        <FeedBanner id={`discover-${item.id}`} label={item.label} meaning={item.hint} count={count} />
      </header>
      {gate && preview.length ? <p className="sx-note">{gate}</p> : null}
      {preview.length ? (
        <div className="sx-row-shell">
          <div className="sx-row-nav">
            {preview.length > windowSize ? (
              <RowArrow
                label={`Show previous ${item.label} profiles`}
                direction="left"
                disabled={!canPrev}
                onClick={() => move(-1)}
              />
            ) : null}
          </div>
          <div className="sx-row-clip">
            <ul className="sx-row" data-start={String(offset)} aria-label={`${item.label} preview`}>
              {shown.map((note, index) => (
                <BrowseCard key={`${item.id}-${note.id}`} note={note} priority={item.id === "smart" && offset + index < 3} />
              ))}
            </ul>
          </div>
          <div className="sx-row-nav">
            {preview.length > windowSize ? (
              <RowArrow
                label={`Show more ${item.label} profiles`}
                direction="right"
                disabled={!canNext}
                onClick={() => move(1)}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="sx-empty is-compact">
          <h3>{gate || (hasMore && count == null ? "No profiles in this preview. View all to check the full list." : emptyLine(item.id, houseCount, false))}</h3>
        </div>
      )}
      <div className="sx-view-all-center">
        {hasMore ? (
          <Link className="sx-view-all" href={discoverResultsHref(item.id)} prefetch={false} scroll={false}>
            View all{count == null ? "" : ` ${count}`} profiles <span aria-hidden>→</span>
          </Link>
        ) : (
          <span className="sx-view-all-slot" aria-hidden />
        )}
      </div>
    </section>
  );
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

  const rankedByView = useMemo(() => {
    const next = {} as Record<BrowseView, BrowseCardNote[]>;
    (Object.keys(lists) as BrowseView[]).forEach((key) => {
      const rows = notesFor(catalog, lists[key]);
      next[key] = !serverResults && key === "custom" && customApplied ? rows.filter((note) => fitsCustom(note, filters)) : rows;
    });
    return next;
  }, [catalog, lists, filters, customApplied, serverResults]);

  const houseCount = feedInfo?.sampled ?? notesFor(catalog, lists.custom).length;
  const listMode = fullResults || filterPage;
  const currentView = ALL_VIEWS.find((item) => item.id === initialView) ?? DEFAULT_VIEWS[0];
  const ranked = !serverResults && currentView.id === "custom" && !customApplied ? [] : rankedByView[currentView.id] ?? [];
  const resultCount = serverResults?.total ?? ranked.length;
  const pages = pageCount(resultCount, serverResults?.pageSize ?? DISCOVER_RESULTS_PAGE_SIZE);
  const currentPage = serverResults?.page ?? Math.min(page, pages);
  const shown = serverResults ? ranked : pageItems(ranked, currentPage, DISCOVER_RESULTS_PAGE_SIZE);
  const pageHref = (next: number) => `${discoverResultsHref(currentView.id, initialFilters)}&page=${next}`;
  const resultHref = discoverResultsHref(currentView.id, filters);
  const discoverHref = filterPage ? "/browse" : resultHref.replace("/browse/results", "/browse");
  const stageHref = filterPage ? filterHref(initialFilters) : fullResults ? pageHref(currentPage) : "/browse";
  const gate = noticeKind ?? (user ? "new_profile" : "sign_in");
  const guidance = {
    sign_in: { title: "Begin with a profile", href: `/login?next=${encodeURIComponent(stageHref)}`, label: "Sign in with Google" },
    new_profile: { title: "Begin with a profile", href: "/app/profiles/new?from=discover", label: "Create a profile" },
    choose_profile: { title: "Choose your profile", href: "/app", label: "Go to Home" },
    restricted: { title: "Discover is unavailable for this profile", href: ownerHref, label: "View your profile" },
  };

  return (
    <div className="sx-stage">
      <header className="sx-hero is-house">
        <div className="sx-hero-copy">
          <p className="sx-eyebrow">Search</p>
          <h1>{listMode ? currentView.label : lookingFor ? `Find your ${lookingFor}` : "Find your match"}</h1>
          {listMode ? <Link href={discoverHref} className="sx-back-to-discover" prefetch={false} scroll={false}>← Back to Discover</Link> : null}
          {user && !notice ? <DiscoverJourney /> : null}
        </div>
        {!notice && !listMode ? (
          <Link className="sx-filter-link" href={ADVANCED_FILTER_HREF} prefetch={false} scroll={false} aria-label="Open advanced filter">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            <span className="sx-filter-link-copy">
              <strong>Filter matches</strong>
              <em>Age, city, community</em>
            </span>
            <span className="sx-filter-link-go">Open</span>
          </Link>
        ) : null}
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
                ? <Link href={stageHref} className={btnPrimary} prefetch={false} scroll={false}>Try again</Link>
                : <Link href={guidance[gate].href} className={btnPrimary}>{guidance[gate].label}</Link>}
              <Link href="/about?tab=help" className={btnGhost} scroll={false}>Contact support</Link>
            </div>
          </div>
        ) : listMode ? (
          <section className="sx-results" aria-live="polite">
            {filterPage && serverResults ? (
              <BrowseFilterDesk key={filterHref(initialFilters)} discover searchAction="/browse/results"
                filters={initialFilters} religions={religions} communities={communities} fromProfile={fromProfile} />
            ) : filterPage ? (
              <BrowseFilterDesk
                discover
                filters={filters}
                religions={religions}
                communities={communities}
                fromProfile={fromProfile}
                onApply={(next) => {
                  setFilters(next);
                  setPage(1);
                  setCustomApplied(true);
                }}
                onClear={() => {
                  setFilters(EMPTY_BROWSE_FILTERS);
                  setPage(1);
                  setCustomApplied(false);
                }}
              />
            ) : null}
            {filterPage && serverResults ? null : (
              <header className="sx-results-head">
                <p>{resultCount} {resultCount === 1 ? "profile" : "profiles"} · {currentView.hint}</p>
                {currentView.id === "custom" && !filterPage ? <Link className={btnGhost} href={filterHref(initialFilters)} prefetch={false} scroll={false}>Edit filters</Link> : null}
              </header>
            )}
            {viewNotes?.[currentView.id] && shown.length ? <p className="sx-note">{viewNotes[currentView.id]}</p> : null}
            {shown.length ? (
              <ul className="sx-grid is-results-list">
                {shown.map((note, index) => (
                  <BrowseCard
                    key={`${currentView.id}-${note.id}`}
                    note={fullResults && serverResults
                      ? { ...note, href: withDiscoverResultsReturn(note.href, pageHref(currentPage)) }
                      : note}
                    priority={index < 3}
                  />
                ))}
              </ul>
            ) : filterPage && serverResults ? null : (
              <div className="sx-empty">
                <h3>{viewNotes?.[currentView.id] || emptyLine(currentView.id, houseCount, !filterPage || customApplied && !serverResults)}</h3>
              </div>
            )}
            {pages > 1 ? (
              <nav className="sx-pager" aria-label="Search pages">
                {currentPage > 1 ? (
                  serverResults
                    ? <Link className={btnGhost} href={pageHref(currentPage - 1)} prefetch={false} scroll={false}>Previous</Link>
                    : <button type="button" className={btnGhost} onClick={() => setPage(currentPage - 1)}>Previous</button>
                ) : (
                  <span />
                )}
                <p>Page {currentPage} of {pages}</p>
                {currentPage < pages ? (
                  serverResults
                    ? <Link className={btnGhost} href={pageHref(currentPage + 1)} prefetch={false} scroll={false}>Next</Link>
                    : <button type="button" className={btnGhost} onClick={() => setPage(currentPage + 1)}>Next</button>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </section>
        ) : (
          <div className="sx-feed is-board is-discover">
            {PREVIEW_VIEWS.map((item) => {
              const notes = rankedByView[item.id] ?? [];
              const count = feedInfo ? feedInfo.counts?.[item.id] : notes.length;
              return <CategoryRow key={item.id} item={item} notes={notes} count={count}
                hasMore={count == null ? !viewNotes?.[item.id] : count > DISCOVER_ROW_WINDOW}
                gate={viewNotes?.[item.id]} houseCount={houseCount} />;
            })}
          </div>
        )}
      </div>
    </div>
  );
}
