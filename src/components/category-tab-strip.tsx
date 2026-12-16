"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Premium left/right scroller for Discover / Interests category tabs. */
export function CategoryTabStrip({
  label,
  activeId,
  scrollbar = false,
  children,
}: {
  label: string;
  activeId: string;
  /** On phones, hide the arrow buttons and show a draggable scrollbar instead. */
  scrollbar?: boolean;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  function syncEdges() {
    const node = scroller.current;
    if (!node) return;
    const max = node.scrollWidth - node.clientWidth;
    setCanPrev(node.scrollLeft > 4);
    setCanNext(max - node.scrollLeft > 4);
  }

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    syncEdges();
    const onScroll = () => syncEdges();
    node.addEventListener("scroll", onScroll, { passive: true });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncEdges) : null;
    resize?.observe(node);
    window.addEventListener("resize", syncEdges);
    return () => {
      node.removeEventListener("scroll", onScroll);
      resize?.disconnect();
      window.removeEventListener("resize", syncEdges);
    };
  }, [children]);

  useEffect(() => {
    const node = scroller.current;
    if (!node || !activeId) return;
    try {
      const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(activeId) : activeId.replace(/[^a-zA-Z0-9_-]/g, "");
      const tab =
        node.querySelector<HTMLElement>(`[data-tab-id="${escaped}"]`) ??
        node.querySelector<HTMLElement>(`#${escaped}`);
      if (tab && typeof tab.scrollIntoView === "function") {
        tab.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
      }
    } catch {
      /* keep the strip usable if a tab id is not a valid selector */
    }
    syncEdges();
  }, [activeId]);

  function nudge(dir: -1 | 1) {
    const node = scroller.current;
    if (!node || typeof node.scrollBy !== "function") return;
    node.scrollBy({ left: dir * Math.max(160, node.clientWidth * 0.7), behavior: "smooth" });
  }

  return (
    <div className={`sx-category-tabs${canPrev ? " has-prev" : ""}${canNext ? " has-next" : ""}${scrollbar ? " is-bar" : ""}`}>
      <button
        type="button"
        className="sx-category-tab-arrow is-left"
        aria-label={`Show previous ${label.toLowerCase()}`}
        disabled={!canPrev}
        onClick={() => nudge(-1)}
      >
        ‹
      </button>
      <div ref={scroller} className="sx-tabs is-3d sx-category-tab-scroll" role="tablist" aria-label={label}>
        {children}
      </div>
      <button
        type="button"
        className="sx-category-tab-arrow is-right"
        aria-label={`Show more ${label.toLowerCase()}`}
        disabled={!canNext}
        onClick={() => nudge(1)}
      >
        ›
      </button>
    </div>
  );
}
