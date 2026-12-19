"use client";

import Link from "next/link";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import {
  DiscoverAllNudge,
  DiscoverLaneEmpty,
  DiscoverPager,
  goOnClick,
  type DiscoverGo,
} from "@/app/browse/discover-parts";
import { emptyCopy, discoverResultsHref, formatCount, PREVIEW_VIEWS } from "@/app/browse/browse-views";
import { type BrowseView } from "@/lib/match/browse-match";
import { discoverCategoryTab, type DiscoverFeedCounts } from "@/lib/match/discover-feed-counts";
import { pageCount } from "@/lib/match/inbox-card";
import { btnGhost } from "@/lib/ui/classes";
import { withDiscoverResultsReturn } from "@/lib/ui/dismiss";

type Rescue = { allHref: string; clearHref?: string };

export function DiscoverTabButtons({
  rankedByView,
  softResults,
  activeViewId,
  resultCount,
  feedCounts,
  rememberedCounts,
  inexact,
  allCount,
  allLowerBound,
  filterTabOn,
  tapped,
  allOn,
  tabAllOn,
  selectedId,
  onOpenCategory,
  onOpenAll,
}: {
  rankedByView: Record<BrowseView, BrowseCardNote[]>;
  softResults: boolean;
  activeViewId: BrowseView;
  resultCount: number;
  feedCounts: DiscoverFeedCounts | undefined;
  rememberedCounts: DiscoverFeedCounts;
  inexact: BrowseView[] | undefined;
  allCount: number | undefined;
  allLowerBound: boolean;
  filterTabOn: boolean;
  tapped: BrowseView | null;
  allOn: boolean;
  tabAllOn: boolean;
  selectedId: BrowseView;
  onOpenCategory: (id: BrowseView) => void;
  onOpenAll: () => void;
}) {
  return (
    <>
      {PREVIEW_VIEWS.map((item) => {
        const notes = rankedByView[item.id] ?? [];
        const tab = discoverCategoryTab({
          fullResults: softResults,
          activeView: activeViewId,
          itemId: item.id,
          resultCount,
          notesLength: notes.length,
          feedCounts,
          rememberedCounts,
        });
        const lowerBound = tab.preview || Boolean(inexact?.includes(item.id));
        // "0+" from a short sample says nothing about the catalogue, so show no number until a real count arrives.
        const count = tab.count === 0 && lowerBound ? undefined : tab.count;
        const shownCount = count == null ? "" : `${formatCount(count)}${lowerBound ? "+" : ""}`;
        const selected = !filterTabOn && (tapped ? item.id === tapped : !allOn && item.id === selectedId);
        const countLabel =
          count == null ? "" : ` · ${shownCount} ${count === 1 && !lowerBound ? "profile" : "profiles"}`;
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
            onClick={() => onOpenCategory(item.id)}
          >
            <span className="sx-tab-glow" aria-hidden />
            <span className="sx-tab-copy">
              <b>{item.label}</b>
            </span>
            {count != null ? <em>{shownCount}</em> : null}
          </button>
        );
      })}
      <button
        type="button"
        role="tab"
        id="discover-tab-all"
        data-tab-id="discover-tab-all"
        aria-selected={tabAllOn}
        aria-controls="discover-panel-custom"
        aria-label={`All profiles${allCount == null ? "" : ` · ${formatCount(allCount)}${allLowerBound ? "+" : ""} profiles`}. Everyone eligible.`}
        tabIndex={tabAllOn ? 0 : -1}
        className={`sx-tab is-3d is-smart${tabAllOn ? " is-on" : ""}`}
        data-tone="smart"
        onClick={onOpenAll}
      >
        <span className="sx-tab-glow" aria-hidden />
        <span className="sx-tab-copy">
          <b>All profiles</b>
        </span>
        {allCount != null ? <em>{`${formatCount(allCount)}${allLowerBound ? "+" : ""}`}</em> : null}
      </button>
    </>
  );
}

/** Placeholder cards shown the instant a tab is tapped, until its list arrives. */
export function DiscoverSkeletonList({ count = 6 }: { count?: number }) {
  return (
    <ul className="sx-grid is-results-list" aria-busy="true" aria-label="Loading profiles">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="sx-card sx-skel sx-skel-card" aria-hidden />
      ))}
    </ul>
  );
}

export function DiscoverResultsPanel({
  view,
  viewNote,
  shown,
  rangeLabel,
  linkReturn,
  pageHref,
  currentPage,
  pages,
  trail,
  houseCount,
  filtersOn,
  rescue,
  allHref,
  onStep,
  onGo,
  pending = false,
  capNote = null,
}: {
  view: { id: BrowseView; label: string };
  viewNote: string | undefined;
  shown: BrowseCardNote[];
  rangeLabel: string;
  linkReturn: boolean;
  pageHref: (page: number) => string;
  currentPage: number;
  pages: number;
  trail: string[] | undefined;
  houseCount: number;
  filtersOn: boolean;
  rescue: Rescue;
  allHref: string;
  onStep: ((page: number) => void) | undefined;
  /** Reports the wait when the server is asked for another page or list. */
  onGo?: DiscoverGo;
  /** A tab or page change is on its way: show placeholders at once instead of the old list. */
  pending?: boolean;
  /** Said when the list is shorter than the count (only the first 1,000 can be paged through). */
  capNote?: string | null;
}) {
  if (pending) return <DiscoverSkeletonList />;
  return (
    <>
      {viewNote && shown.length ? (
        <p className="sx-note">{viewNote}</p>
      ) : null}
      {shown.length ? (
        <p className="sx-note" data-testid="discover-range">{rangeLabel}</p>
      ) : null}
      {shown.length && capNote ? <p className="sx-note">{capNote}</p> : null}
      {shown.length ? (
        <ul className="sx-grid is-results-list">
          {shown.map((note, index) => (
            <BrowseCard
              key={`${view.id}-${note.id}`}
              note={linkReturn
                ? { ...note, href: withDiscoverResultsReturn(note.href, pageHref(currentPage)) }
                : note}
              priority={index < 3}
              trail={trail}
            />
          ))}
        </ul>
      ) : viewNote ? (
        <DiscoverLaneEmpty title="Nothing in this list" lead={viewNote} />
      ) : (
        <DiscoverLaneEmpty
          {...emptyCopy(
            view.id,
            houseCount,
            view.id === "custom" && filtersOn,
          )}
          rescue={view.id === "custom" && !filtersOn ? undefined : rescue}
        />
      )}
      {shown.length && currentPage >= pages && view.id !== "custom" ? (
        <DiscoverAllNudge label={view.label} href={allHref} onGo={onGo} />
      ) : null}
      {pages > 1 ? (
        <DiscoverPager
          page={currentPage}
          pages={pages}
          hrefFor={pageHref}
          onStep={onStep}
          onGo={onGo}
        />
      ) : null}
    </>
  );
}

export function DiscoverFeedPanel({
  activeFeed,
  feedNotes,
  feedTotal,
  feedTotalLower = false,
  feedGate,
  feedMore,
  feedTrail,
  houseCount,
  pageSize,
  rescue,
  allHref,
  onGo,
  pending = false,
}: {
  activeFeed: { id: BrowseView; label: string };
  feedNotes: BrowseCardNote[];
  feedTotal: number | undefined;
  feedTotalLower?: boolean;
  feedGate: string | undefined;
  feedMore: boolean;
  feedTrail: string[] | undefined;
  houseCount: number;
  pageSize: number;
  rescue: Rescue;
  allHref: string;
  /** Reports the wait when "View all", "Next" or "All profiles" is opened. */
  onGo?: DiscoverGo;
  /** A move to another list is on its way: show placeholders at once instead of the old preview. */
  pending?: boolean;
}) {
  if (pending) return <DiscoverSkeletonList />;
  return (
    <>
      {feedMore ? (
        <div className="sx-discover-actions">
          <Link
            className="sx-view-all"
            href={discoverResultsHref(activeFeed.id)}
            prefetch
            scroll={false}
            onClick={goOnClick(onGo, discoverResultsHref(activeFeed.id), activeFeed.label)}
          >
            View all{feedTotal == null ? "" : ` ${formatCount(feedTotal)}${feedTotalLower ? "+" : ""}`} profiles <span aria-hidden>→</span>
          </Link>
        </div>
      ) : null}
      {feedGate && feedNotes.length ? <p className="sx-note">{feedGate}</p> : null}
      {feedNotes.length ? (
        <p className="sx-note" data-testid="discover-range">
          {`Showing 1–${feedNotes.length}${feedTotal == null ? "" : ` of ${formatCount(feedTotal)}${feedTotalLower ? "+" : ""}`} profiles`}
        </p>
      ) : null}
      {feedNotes.length ? (
        <ul className="sx-grid is-results-list">
          {feedNotes.map((note, index) => (
            <BrowseCard key={`${activeFeed.id}-${note.id}`} note={note} priority={index < 3} trail={feedTrail} />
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
        <DiscoverAllNudge label={activeFeed.label} href={allHref} onGo={onGo} />
      ) : null}
      {feedNotes.length && feedMore ? (
        <nav className="sx-pager" aria-label="Search pages">
          <span />
          <p>Page 1{feedTotal == null ? "" : ` of ${pageCount(feedTotal, pageSize)}${feedTotalLower ? "+" : ""}`}</p>
          <Link
            className={btnGhost}
            href={`${discoverResultsHref(activeFeed.id)}&page=2`}
            prefetch
            scroll={false}
            onClick={goOnClick(onGo, `${discoverResultsHref(activeFeed.id)}&page=2`, "page 2")}
          >
            Next
          </Link>
        </nav>
      ) : null}
    </>
  );
}
