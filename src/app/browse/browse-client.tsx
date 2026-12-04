"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { EMPTY_BROWSE_FILTERS, profileFitsBrowse, type BrowseFilters } from "@/lib/match/browse-filters";
import { type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";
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
    hint: "The introductions we’d put first",
    empty: "No matching profiles here yet",
  },
  { id: "kundali", label: "Kundali match", short: "Kundali", hint: "18 or more of 36", empty: "No kundali matches here yet" },
];

const EXTRA_VIEWS: ViewItem[] = [
  { id: "nearby", label: "Nearby", short: "Nearby", hint: "Within 100 km", empty: "No profiles within 100 km yet" },
  { id: "community", label: "Same community", short: "Same community", hint: "Your community", empty: "No one from your community yet" },
  { id: "custom", label: "Advanced filter", short: "Advanced filter", hint: "Age, city, community", empty: "No profiles match these choices" },
];

const ALL_VIEWS = [...DEFAULT_VIEWS, ...EXTRA_VIEWS];
const PREVIEW_VIEWS = ALL_VIEWS.filter((item) => item.id !== "custom");
export const DISCOVER_PREVIEW_LIMIT = 5;
export const DISCOVER_ROW_WINDOW = 4;
export const DISCOVER_RESULTS_PAGE_SIZE = 10;
export const ADVANCED_FILTER_HREF = "/browse/filter";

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
  if (houseCount === 0) return "No profiles are live yet.";
  if (view === "custom") {
    return filtered
      ? "No one matches these filters. Widen the age or the city."
      : "Choose filters, then tap Apply to see profiles.";
  }
  if (view === "nearby") return "No one is within 100 km. Other profiles are still in Smart picks.";
  if (view === "community") return "No one from your community is here. Other profiles are still in Smart picks.";
  if (view === "kundali") return "No kundali match of 18 or more. Other profiles are still in Smart picks.";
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
  gate,
  houseCount,
}: {
  item: ViewItem;
  notes: BrowseCardNote[];
  count: number;
  gate?: string;
  houseCount: number;
}) {
  const [start, setStart] = useState(0);
  const preview = notes;
  const windowSize = Math.min(DISCOVER_ROW_WINDOW, Math.max(preview.length, 1));
  const shown = preview.slice(start, start + windowSize);
  const canPrev = start > 0;
  const canNext = start + windowSize < preview.length;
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
            <ul className="sx-row" data-start={String(start)}>
              {shown.map((note, index) => (
                <BrowseCard key={`${item.id}-${note.id}`} note={note} priority={item.id === "smart" && start + index < 3} />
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
          <h3>{gate || emptyLine(item.id, houseCount, false)}</h3>
        </div>
      )}
      <div className="sx-view-all-center">
        {count > DISCOVER_PREVIEW_LIMIT ? (
          <a className="sx-view-all" href={discoverResultsHref(item.id)}>
            View all {count} profiles <span aria-hidden>→</span>
          </a>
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
  lookNote = null,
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
  resultPage,
  resultPages,
  resultTotal,
  fromProfile,
}: {
  lookingFor: string | null;
  notice: string | null;
  lookNote?: string | null;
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
  resultPage?: number;
  resultPages?: number;
  resultTotal?: number;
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
      next[key] = key === "custom" && customApplied ? rows.filter((note) => fitsCustom(note, filters)) : rows;
    });
    return next;
  }, [catalog, lists, filters, customApplied]);

  const houseCount = useMemo(() => notesFor(catalog, lists.custom).length, [catalog, lists]);
  const listMode = fullResults || filterPage;
  const currentView = ALL_VIEWS.find((item) => item.id === initialView) ?? DEFAULT_VIEWS[0];
  const ranked = currentView.id === "custom" && !customApplied ? [] : rankedByView[currentView.id] ?? [];
  const pages = resultPages ?? pageCount(ranked.length, DISCOVER_RESULTS_PAGE_SIZE);
  const currentPage = resultPage ?? Math.min(page, pages);
  const shown = resultPages ? ranked : pageItems(ranked, currentPage, DISCOVER_RESULTS_PAGE_SIZE);
  const resultHref = discoverResultsHref(currentView.id, filters);
  const totalShown = PREVIEW_VIEWS.reduce((sum, item) => sum + (rankedByView[item.id]?.length ?? 0), 0);
  const discoverHref = filterPage ? "/browse" : resultHref.replace("/browse/results", "/browse");

  return (
    <div className="sx-stage">
      <header className="sx-hero is-house">
        <div className="sx-hero-copy">
          <p className="sx-eyebrow">Search</p>
          <h1>{listMode ? currentView.label : lookingFor ? `Find your ${lookingFor}` : "Find your match"}</h1>
          {listMode ? <Link href={discoverHref} className="sx-back-to-discover">← Back to Discover</Link> : null}
          {user && !notice ? <DiscoverJourney /> : null}
        </div>
        {!notice && !listMode ? (
          <a className="sx-filter-link" href={ADVANCED_FILTER_HREF} aria-label="Open advanced filter">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            <span className="sx-filter-link-copy">
              <strong>Filter matches</strong>
              <em>Age, city, community</em>
            </span>
            <span className="sx-filter-link-go">Open</span>
          </a>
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
            <p className="browse-kicker">Members only</p>
            <h2>Begin with a profile</h2>
            <p>{notice}</p>
            <div className="browse-panel-actions">
              {user ? (
                <Link href="/app/profiles/new" className={btnPrimary}>Create a profile</Link>
              ) : (
                <Link href="/login" className={btnPrimary}>Sign in with Gmail</Link>
              )}
              <Link href="/contact" className={btnGhost}>Write to us</Link>
            </div>
          </div>
        ) : listMode ? (
          <section className="sx-results" aria-live="polite">
            {filterPage ? (
              <BrowseFilterDesk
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
            <header className="sx-results-head">
              <p>{resultTotal ?? ranked.length} {(resultTotal ?? ranked.length) === 1 ? "profile" : "profiles"} · {currentView.hint}</p>
            </header>
            {viewNotes?.[currentView.id] && shown.length ? <p className="sx-note">{viewNotes[currentView.id]}</p> : null}
            {shown.length ? (
              <ul className="sx-grid is-results-list">
                {shown.map((note, index) => (
                  <BrowseCard key={`${currentView.id}-${note.id}`} note={note} priority={index < 3} />
                ))}
              </ul>
            ) : (
              <div className="sx-empty">
                <h3>{viewNotes?.[currentView.id] || emptyLine(currentView.id, houseCount, customApplied)}</h3>
              </div>
            )}
            {pages > 1 ? (
              <nav className="sx-pager" aria-label="Search pages">
                {currentPage > 1 ? (
                  resultPages ? (
                    <Link href={`${resultHref}&page=${currentPage - 1}`} className={btnGhost}>Previous</Link>
                  ) : (
                    <button type="button" className={btnGhost} onClick={() => setPage(currentPage - 1)}>Previous</button>
                  )
                ) : (
                  <span />
                )}
                <p>Page {currentPage} of {pages}</p>
                {currentPage < pages ? (
                  resultPages ? (
                    <Link href={`${resultHref}&page=${currentPage + 1}`} className={btnGhost}>Next</Link>
                  ) : (
                    <button type="button" className={btnGhost} onClick={() => setPage(currentPage + 1)}>Next</button>
                  )
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </section>
        ) : (
          <div className="sx-feed is-board">
            {PREVIEW_VIEWS.map((item) => (
              <CategoryRow
                key={item.id}
                item={item}
                notes={rankedByView[item.id] ?? []}
                count={rankedByView[item.id]?.length ?? 0}
                gate={viewNotes?.[item.id]}
                houseCount={houseCount}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
