"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { CategoryTabStrip } from "@/components/category-tab-strip";
import { PROFILE_SECTION_NAV, type ProfileEditTarget, type ProfileNavId } from "@/lib/profile/sections";

export type StudioTabId = ProfileNavId;

/** Keep edit studio tabs identical to create wizard / profile view nav. */
export const STUDIO_TABS: readonly {
  id: StudioTabId;
  label: string;
  short: string;
  mark: string;
  page?: number;
}[] = PROFILE_SECTION_NAV.map((tab, index) => ({
  id: tab.id,
  label: tab.label,
  short: tab.short,
  mark: tab.mark,
  page: tab.id === "album" || tab.id === "about" ? undefined : index + 1,
}));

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
  if (STUDIO_TABS.some((item) => item.id === section)) return section as StudioTabId;
  return "personal";
}

export function studioTabId(id: string) {
  return `studio-tab-${id}`;
}

export function studioTabClass(on: boolean, done = false) {
  return `sx-tab is-3d studio-jewel${on ? " is-on is-current" : ""}${done && !on ? " is-done" : ""}`;
}

export function StudioTabRail({
  label,
  activeId,
  caption,
  children,
}: {
  label: string;
  activeId: string;
  caption?: string;
  children: ReactNode;
}) {
  return (
    <div className="studio-tab-rail">
      <CategoryTabStrip label={label} activeId={activeId}>
        {children}
      </CategoryTabStrip>
      {caption ? (
        <p className="studio-tab-progress" aria-live="polite">
          {caption}
        </p>
      ) : null}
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
    url.searchParams.set("section", id);
    window.history.replaceState(null, "", url);
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  return (
    <StudioCtx.Provider value={{ tab, page, setTab: choose }}>
      <div className="profile-studio" data-tab={tab}>
        <StudioTabRail
          label="Edit profile sections"
          activeId={studioTabId(tab)}
          caption={`${STUDIO_TABS.findIndex((row) => row.id === tab) + 1} of ${STUDIO_TABS.length} · ${STUDIO_TABS.find((row) => row.id === tab)?.short ?? ""}`}
        >
          {STUDIO_TABS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={studioTabId(item.id)}
              data-tab-id={studioTabId(item.id)}
              data-tab={item.id}
              className={studioTabClass(tab === item.id)}
              aria-selected={tab === item.id}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => choose(item.id)}
            >
              <span className="sx-tab-glow" aria-hidden />
              <span className="sx-tab-copy">
                <b>{item.short}</b>
                {item.label !== item.short ? <span className="sx-tab-hint">{item.label}</span> : null}
              </span>
              <em>{index + 1}</em>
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
