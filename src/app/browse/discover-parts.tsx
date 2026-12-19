"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import Link from "next/link";
import { useEffect, useState, type ComponentProps, type FocusEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { NavGlyph } from "@/components/nav-icons";
import { btnGhost } from "@/lib/ui/classes";

/** Starts a slow move to another page and says what is loading; set by the page so it can show the wait. */
export type DiscoverGo = (href: string, label: string) => void;

/**
 * Turns a plain click on a link into an in-app move that reports its wait. Ctrl/Cmd/Shift/middle clicks keep
 * their normal meaning (new tab or window), and without a handler the link works as an ordinary link.
 */
export function goOnClick(go: DiscoverGo | undefined, href: string, label: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (!go || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(href, label);
  };
}

/** The small "Loading …" pill and a progress line: the answer to "did my tap work?" while a page is on its way. */
export function DiscoverWaiting({ label }: { label: string }) {
  return (
    <div className="sx-waiting" role="status" aria-live="polite">
      <span className="sx-waiting-spin" aria-hidden />
      <span>Loading {label}…</span>
    </div>
  );
}

export function DiscoverLaneEmpty({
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
export function DiscoverAllNudge({ label, href, onGo }: { label: string; href: string; onGo?: DiscoverGo }) {
  return (
    <div className="sx-discover-actions">
      <Link
        className="sx-view-all is-3d"
        href={href}
        prefetch
        scroll={false}
        title={`End of ${label}`}
        onClick={goOnClick(onGo, href, "All profiles")}
      >
        All profiles <span aria-hidden>→</span>
      </Link>
    </div>
  );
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

export function DiscoverJourney() {
  const mounted = useMounted();
  const [tip, setTip] = useState<JourneyTip | null>(null);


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

export function DiscoverPager({
  page,
  pages,
  hrefFor,
  onStep,
  onGo,
}: {
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
  /** Reports the wait when a page is fetched from the server. */
  onGo?: DiscoverGo;
  /** When set, paging stays on the client instead of navigating. */
  onStep?: (page: number) => void;
}) {
  function step(target: number, label: string) {
    return onStep ? (
      <button type="button" className={btnGhost} onClick={() => onStep(target)}>
        {label}
      </button>
    ) : (
      <Link
        className={btnGhost}
        href={hrefFor(target)}
        prefetch
        scroll={false}
        onClick={goOnClick(onGo, hrefFor(target), `page ${target}`)}
      >
        {label}
      </Link>
    );
  }
  return (
    <nav className="sx-pager" aria-label="Search pages">
      {page > 1 ? step(page - 1, "Previous") : <span />}
      <p>Page {page} of {pages}</p>
      {page < pages ? step(page + 1, "Next") : <span />}
    </nav>
  );
}

type FilterDeskProps = ComponentProps<typeof BrowseFilterDesk>;

export function DiscoverFilterModal({
  filters,
  religions,
  communities,
  fromProfile,
  onApplied,
  onClose,
}: Pick<FilterDeskProps, "filters" | "religions" | "communities" | "fromProfile" | "onApplied"> & {
  onClose: () => void;
}) {
  return (
    <div className="sx-filter-modal" role="dialog" aria-modal="true" aria-label="Advanced filter">
      <div className="sx-filter-sheet">
        <button type="button" className="sx-filter-close" aria-label="Close filter" onClick={onClose}>×</button>
        <BrowseFilterDesk
          discover
          searchAction="/browse"
          filters={filters}
          religions={religions}
          communities={communities}
          fromProfile={fromProfile}
          onApplied={onApplied}
        />
      </div>
    </div>
  );
}