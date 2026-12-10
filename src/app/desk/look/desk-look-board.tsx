"use client";

import { useEffect, useMemo, useState } from "react";
import { BrowseCard, type BrowseCardNote } from "@/app/browse/browse-card";
import { BrowseFilterDesk } from "@/app/browse/browse-filter-desk";
import { DISCOVER_PAGE_SIZE as DISCOVER_RESULTS_PAGE_SIZE } from "@/lib/match/browse-query";
import { EMPTY_BROWSE_FILTERS, profileFitsBrowse, type BrowseFilters } from "@/lib/match/browse-filters";
import { pageCount, pageItems } from "@/lib/match/inbox-card";
import { ACTIVE_DAYS, activityTier } from "@/lib/match/browse-priority";
import { yearsFromDob } from "@/lib/profile/completeness";
import { btnGhost } from "@/lib/ui/classes";

export type LookSort = "newest" | "oldest" | "active" | "inactive" | "age_asc" | "age_desc" | "place" | "name";
export type LookAudience = "any" | "subscribed" | "unsubscribed";
export type LookLogin = "any" | "active" | "inactive";
export type LookFields = "any" | "mandatory" | "all" | "mandatory_gap" | "optional_gap";

function fits(note: BrowseCardNote, filters: BrowseFilters): boolean {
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

function lastSeenMs(note: BrowseCardNote): number {
  return Date.parse(note.last_seen_at ?? "") || 0;
}

function placeKey(note: BrowseCardNote) {
  return [note.state, note.city].filter(Boolean).join(" ").toLowerCase();
}

export function noteFitsLook(
  note: BrowseCardNote,
  filters: BrowseFilters,
  extras: { audience: LookAudience; login: LookLogin; fields?: LookFields },
  now = Date.now(),
): boolean {
  if (!fits(note, filters)) return false;
  const fields = extras.fields ?? "any";
  const mandatory = note.staff?.ready === true;
  const allFields = note.staff?.allFields === true;
  if (fields === "mandatory" && !mandatory) return false;
  if (fields === "all" && !allFields) return false;
  if (fields === "mandatory_gap" && mandatory) return false;
  if (fields === "optional_gap" && (!mandatory || allFields)) return false;
  if (extras.audience === "subscribed" && !note.subscribed) return false;
  if (extras.audience === "unsubscribed" && note.subscribed) return false;
  if (extras.login === "any") return true;
  const active = activityTier(note.last_seen_at, false, now) > 0;
  return extras.login === "active" ? active : !active;
}

export function sortLookNotes(notes: BrowseCardNote[], sort: LookSort): BrowseCardNote[] {
  const next = [...notes];
  next.sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "en", { sensitivity: "base" });
    if (sort === "place") return placeKey(a).localeCompare(placeKey(b), "en", { sensitivity: "base" });
    if (sort === "age_asc" || sort === "age_desc") {
      const ageA = a.date_of_birth ? yearsFromDob(a.date_of_birth) : null;
      const ageB = b.date_of_birth ? yearsFromDob(b.date_of_birth) : null;
      const left = ageA ?? (sort === "age_asc" ? 999 : -1);
      const right = ageB ?? (sort === "age_asc" ? 999 : -1);
      return sort === "age_asc" ? left - right : right - left;
    }
    if (sort === "active" || sort === "inactive") {
      const timeA = lastSeenMs(a);
      const timeB = lastSeenMs(b);
      return sort === "active" ? timeB - timeA : timeA - timeB;
    }
    const timeA = Date.parse(a.created_at ?? "") || 0;
    const timeB = Date.parse(b.created_at ?? "") || 0;
    return sort === "oldest" ? timeA - timeB : timeB - timeA;
  });
  return next;
}

const LOOK_KEY = "desk-look-filters";

function readLookMemory(): {
  filters: BrowseFilters;
  sort: LookSort;
  audience: LookAudience;
  login: LookLogin;
  fields: LookFields;
  page: number;
  applied: boolean;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(sessionStorage.getItem(LOOK_KEY) ?? "") as {
      filters?: BrowseFilters;
      sort?: LookSort;
      audience?: LookAudience;
      login?: LookLogin;
      fields?: LookFields;
      page?: number;
      applied?: boolean;
    };
    if (!parsed?.applied || !parsed.filters) return null;
    return {
      filters: { ...EMPTY_BROWSE_FILTERS, ...parsed.filters },
      sort: parsed.sort ?? "newest",
      audience: parsed.audience ?? "any",
      login: parsed.login ?? "any",
      fields: parsed.fields ?? "any",
      page: parsed.page && parsed.page > 0 ? parsed.page : 1,
      applied: true,
    };
  } catch {
    return null;
  }
}

export function DeskLookBoard({
  notes,
  limited = false,
  religions,
  communities,
}: {
  notes: BrowseCardNote[];
  limited?: boolean;
  religions: string[];
  communities: string[];
}) {
  const [filters, setFilters] = useState<BrowseFilters>(EMPTY_BROWSE_FILTERS);
  const [sort, setSort] = useState<LookSort>("newest");
  const [audience, setAudience] = useState<LookAudience>("any");
  const [login, setLogin] = useState<LookLogin>("any");
  const [fields, setFields] = useState<LookFields>("any");
  const [applied, setApplied] = useState(false);
  const [page, setPage] = useState(1);
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const saved = readLookMemory();
      if (saved) {
        setFilters(saved.filters);
        setSort(saved.sort);
        setAudience(saved.audience);
        setLogin(saved.login);
        setFields(saved.fields);
        setPage(saved.page);
        setApplied(true);
      }
      setBooted(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!booted) return;
    try {
      sessionStorage.setItem(LOOK_KEY, JSON.stringify({ filters, sort, audience, login, fields, page, applied }));
    } catch {
      // Filters still work when the browser doesn't allow session storage.
    }
  }, [applied, audience, booted, fields, filters, login, page, sort]);

  const ranked = useMemo(() => {
    if (!applied) return [];
    return sortLookNotes(
      notes.filter((note) => noteFitsLook(note, filters, { audience, login, fields })),
      sort,
    );
  }, [applied, audience, fields, filters, login, notes, sort]);
  const pages = pageCount(ranked.length, DISCOVER_RESULTS_PAGE_SIZE);
  const currentPage = Math.min(page, pages);
  const shown = pageItems(ranked, currentPage, DISCOVER_RESULTS_PAGE_SIZE);

  return (
    <section className="desk-panel sx-results" aria-live="polite">
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Filters</p>
          <h2>Filters</h2>
          <p>
            Same Discover filters, plus membership and last login. Active is a login within {ACTIVE_DAYS} days.
            Nothing lists until you Apply.
          </p>
        </div>
      </header>
      <BrowseFilterDesk
        includeKind
        sort={sort}
        onSortChange={(next) => {
          setSort(next as LookSort);
          setPage(1);
        }}
        audience={audience}
        onAudienceChange={(next) => {
          setAudience(next as LookAudience);
          setPage(1);
        }}
        login={login}
        onLoginChange={(next) => {
          setLogin(next as LookLogin);
          setPage(1);
        }}
        fields={fields}
        onFieldsChange={(next) => {
          setFields(next as LookFields);
          setPage(1);
        }}
        filters={filters}
        religions={religions}
        communities={communities}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
          setApplied(true);
        }}
        onClear={() => {
          setFilters(EMPTY_BROWSE_FILTERS);
          setSort("newest");
          setAudience("any");
          setLogin("any");
          setFields("any");
          setPage(1);
          setApplied(false);
          sessionStorage.removeItem(LOOK_KEY);
        }}
      />
      <header className="sx-results-head">
        <p>
          {applied
            ? `${ranked.length} ${ranked.length === 1 ? "profile" : "profiles"}`
            : "Choose filters, then Apply"}
        </p>
      </header>
      {limited ? <p className="browse-saved-note">Filters cover the {notes.length} most recently updated profiles. Use Members to find an older profile by name or ID.</p> : null}
      {shown.length ? (
        <ul className="sx-grid is-results-list">
          {shown.map((note, index) => (
            <BrowseCard key={note.id} note={note} priority={index < 3} />
          ))}
        </ul>
      ) : (
        <div className="sx-empty">
          <h3>{applied ? "No profiles match these choices" : "Choose filters, then tap Apply to see profiles."}</h3>
        </div>
      )}
      {applied && pages > 1 ? (
        <nav className="sx-pager" aria-label="Look pages">
          {currentPage > 1 ? (
            <button type="button" className={btnGhost} onClick={() => setPage(currentPage - 1)}>
              Previous
            </button>
          ) : (
            <span />
          )}
          <p>
            Page {currentPage} of {pages}
          </p>
          {currentPage < pages ? (
            <button type="button" className={btnGhost} onClick={() => setPage(currentPage + 1)}>
              Next
            </button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}
