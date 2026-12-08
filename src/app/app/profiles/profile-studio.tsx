"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FieldMark } from "@/app/app/profiles/field-mark";
import type { ProfileEditTarget } from "@/lib/profile/sections";

export type StudioTabId = "album" | "personal" | "life" | "faith" | "family" | "about" | "partner";

export const STUDIO_TABS: readonly {
  id: StudioTabId;
  label: string;
  short: string;
  mark: string;
  page?: number;
}[] = [
  { id: "album", label: "Photos", short: "Photos", mark: "Photograph" },
  { id: "personal", label: "Personal", short: "Personal", mark: "Name", page: 1 },
  { id: "life", label: "Education & work", short: "Education", mark: "Occupation", page: 2 },
  { id: "faith", label: "Faith & Kundali", short: "Faith", mark: "Religion", page: 3 },
  { id: "family", label: "Family", short: "Family", mark: "Family", page: 4 },
  { id: "about", label: "Introduction", short: "Intro", mark: "About" },
  { id: "partner", label: "Partner preference", short: "Match", mark: "Partner", page: 5 },
];

const StudioCtx = createContext<{
  tab: StudioTabId;
  page: number;
  setTab: (id: StudioTabId) => void;
} | null>(null);

export function useStudioTab() {
  return useContext(StudioCtx);
}

export function studioTabFromSection(section?: ProfileEditTarget): StudioTabId {
  if (!section) return "personal";
  if (section === "work") return "life";
  if (STUDIO_TABS.some((item) => item.id === section)) return section as StudioTabId;
  return "personal";
}

export function StudioTabRail({ label, children }: { label: string; children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  function measure() {
    const el = scroller.current;
    if (!el) return;
    setEdge({
      left: el.scrollLeft > 6,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 6,
    });
  }
  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  function move(dir: number) {
    scroller.current?.scrollBy({ left: dir * 168, behavior: "smooth" });
    window.setTimeout(measure, 280);
  }
  return (
    <div className={`studio-tab-rail${edge.left ? " can-left" : ""}${edge.right ? " can-right" : ""}`}>
      <button type="button" className="studio-tab-arrow is-left" aria-label="Earlier sections" disabled={!edge.left} onClick={() => move(-1)}>
        ‹
      </button>
      <div className="studio-tab-clip" ref={scroller}>
        <nav className="profile-wizard-steps profile-studio-tabs" aria-label={label}>
          {children}
        </nav>
      </div>
      <button type="button" className="studio-tab-arrow is-right" aria-label="More sections" disabled={!edge.right} onClick={() => move(1)}>
        ›
      </button>
    </div>
  );
}

export function ProfileStudio({
  initial,
  album,
  about,
  children,
}: {
  initial?: ProfileEditTarget;
  album: ReactNode;
  about: ReactNode;
  children: ReactNode;
}) {
  const [tab, setTab] = useState<StudioTabId>(() => studioTabFromSection(initial));
  const page = useMemo(() => STUDIO_TABS.find((row) => row.id === tab)?.page ?? 1, [tab]);
  const formOpen = tab !== "album" && tab !== "about";

  function choose(id: StudioTabId) {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set("edit", "1");
    url.searchParams.set("section", id === "life" ? "work" : id);
    window.history.replaceState(null, "", url);
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  return (
    <StudioCtx.Provider value={{ tab, page, setTab: choose }}>
      <div className="profile-studio" data-tab={tab}>
        <StudioTabRail label="Edit profile sections">
          {STUDIO_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? "is-current" : ""}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => choose(item.id)}
            >
              <b>
                <FieldMark label={item.mark} />
              </b>
              <span>
                <strong>{item.short}</strong>
                <small>{item.label}</small>
              </span>
            </button>
          ))}
        </StudioTabRail>
        <div className="profile-studio-pane" hidden={tab !== "album"}>
          {album}
        </div>
        <div className="profile-studio-pane" hidden={tab !== "about"}>
          {about}
        </div>
        <div className="profile-studio-pane" hidden={!formOpen}>
          {children}
        </div>
      </div>
    </StudioCtx.Provider>
  );
}
