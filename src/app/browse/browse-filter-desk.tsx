"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { DISCOVER_SORTS, discoverApplyHref, EMPTY_BROWSE_FILTERS, type BrowseFilters } from "@/lib/match/browse-filters";
import { enrichFormLists, listsFromSeed } from "@/lib/profile/form-lists-seed";
import { preferThenList } from "@/lib/profile/form-lists";
import { useSafeRouter } from "@/lib/nav/safe-router";
import { Select3d } from "@/components/select3d";
import { MARITAL_STATUSES } from "@/lib/profile/options";
import { btnGhost, btnPrimary, inputClass } from "@/lib/ui/classes";

const SEED = enrichFormLists(listsFromSeed());

function sorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

export function BrowseFilterDesk({
  filters,
  religions,
  communities,
  includeKind = false,
  sort,
  onSortChange,
  audience,
  onAudienceChange,
  login,
  onLoginChange,
  fields,
  onFieldsChange,
  onApply,
  onApplied,
  onClear,
  fromProfile,
  discover = false,
  searchAction,
}: {
  filters: BrowseFilters;
  religions: string[];
  communities: string[];
  discover?: boolean;
  searchAction?: string;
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
  includeKind?: boolean;
  sort?: string;
  onSortChange?: (next: string) => void;
  audience?: string;
  onAudienceChange?: (next: string) => void;
  login?: string;
  onLoginChange?: (next: string) => void;
  fields?: string;
  onFieldsChange?: (next: string) => void;
  onApply?: (next: BrowseFilters) => void;
  onApplied?: (href: string) => void;
  onClear?: () => void;
}) {
  const countries = SEED.countries;
  const states = SEED.states;
  const cities = SEED.cities;
  const lifestyles = SEED.diets;
  const educations = SEED.educations;
  const incomes = SEED.hopeIncomes;
  const router = useSafeRouter();
  const [navigating, startTransition] = useTransition();
  const [source, setSource] = useState(filters);
  const [draft, setDraft] = useState<BrowseFilters>(filters);
  const [ageError, setAgeError] = useState(false);
  const ageErrorId = useId();
  const pending = navigating;

  if (source !== filters) {
    setSource(filters);
    setDraft(filters);
    setAgeError(false);
  }

  const cityOptions = useMemo(
    () =>
      preferThenList(
        sorted(
          cities
            .filter((row) => (draft.state.length ? draft.state.includes(row.state) : discover))
            .map((row) => row.name),
        ),
        fromProfile?.city,
      ),
    [cities, discover, draft.state, fromProfile?.city],
  );
  const countryOptions = useMemo(() => preferThenList(countries, fromProfile?.country), [countries, fromProfile?.country]);
  const stateOptions = useMemo(() => preferThenList(states, fromProfile?.state), [states, fromProfile?.state]);
  const religionOptions = useMemo(
    () => preferThenList(religions, fromProfile?.religion),
    [religions, fromProfile?.religion],
  );
  const communityOptions = useMemo(
    () => preferThenList(communities, fromProfile?.community),
    [communities, fromProfile?.community],
  );
  const lifestyleOptions = useMemo(
    () => preferThenList(lifestyles, fromProfile?.lifestyle),
    [lifestyles, fromProfile?.lifestyle],
  );
  const educationOptions = useMemo(
    () => preferThenList(educations, fromProfile?.education),
    [educations, fromProfile?.education],
  );
  const incomeOptions = useMemo(
    () => preferThenList(incomes, fromProfile?.income, false),
    [incomes, fromProfile?.income],
  );

  const actions = (
    <div className="sx-filter-actions">
      <button type="submit" className={btnPrimary} disabled={pending}>
        {pending ? "Searching…" : "Apply"}
      </button>
      <button
        type="button"
        className={btnGhost}
        disabled={pending}
        onClick={() => {
          setDraft(EMPTY_BROWSE_FILTERS);
          setAgeError(false);
          onClear?.();
        }}
      >
        Clear
      </button>
    </div>
  );

  return (
    <form
      className={`sx-filter${discover ? " is-discover-filter" : ""}`}
      aria-busy={pending || undefined}
      action={searchAction}
      method={searchAction ? "get" : undefined}
      onSubmit={(event) => {
        if (pending) {
          event.preventDefault();
          return;
        }
        if (discover && draft.ageMin != null && draft.ageMax != null && draft.ageMin > draft.ageMax) {
          event.preventDefault();
          setAgeError(true);
          event.currentTarget.querySelector<HTMLInputElement>("[name=age_max]")?.focus();
          return;
        }
        if (discover) {
          event.preventDefault();
          const href = discoverApplyHref(draft);
          onApplied?.(href);
          startTransition(() => {
            if (router) router.push(href);
            else window.location.assign(href);
          });
          return;
        }
        if (searchAction) {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const params = new URLSearchParams();
          for (const [key, value] of data.entries()) {
            if (key === "page") continue;
            const next = String(value).trim();
            if (next) params.append(key, next);
          }
          const href = params.size ? `${searchAction}?${params.toString()}` : searchAction;
          startTransition(() => {
            if (router) router.push(href, { scroll: false });
            else window.location.assign(href);
          });
          return;
        }
        event.preventDefault();
        onApply?.(draft);
      }}
    >
      {searchAction ? <input type="hidden" name="view" value="custom" /> : null}
      {discover && searchAction === "/browse" ? <input type="hidden" name="all" value="1" /> : null}
      {searchAction && !includeKind ? draft.kind.map((kind) => <input key={kind} type="hidden" name="kind" value={kind} />) : null}
      <div className="sx-filter-head">
        <div>
          <p>
            {includeKind
              ? "Choose filters, then Apply. Active = recent login."
              : discover
                ? "Search by name or Profile ID, or use filters."
                : "Choose filters, then Apply."}
          </p>
        </div>
        {discover ? null : actions}
      </div>
      <div className="sx-fields">
        {discover ? (
          <label className="sx-discover-find">
            <span>Name or Profile ID</span>
            <input
              name="q"
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              maxLength={80}
              placeholder="e.g. Priya or MC-KA-F-00001"
              value={draft.q}
              className={`${inputClass} sx-discover-find-input`}
              onChange={(event) => setDraft((prev) => ({ ...prev, q: event.target.value }))}
            />
          </label>
        ) : null}
        <label>
          <span>Age from</span>
          <input
            name="age_min"
            type="number"
            min={18}
            max={80}
            placeholder="18"
            value={draft.ageMin ?? ""}
            className={inputClass}
            onChange={(event) => {
              setAgeError(false);
              setDraft((prev) => ({
                ...prev,
                ageMin: event.target.value ? Number.parseInt(event.target.value, 10) : null,
              }));
            }}
          />
        </label>
        <label>
          <span>Age to</span>
          <input
            name="age_max"
            type="number"
            min={18}
            max={80}
            placeholder="80"
            value={draft.ageMax ?? ""}
            className={inputClass}
            aria-invalid={ageError || undefined}
            aria-describedby={ageError ? ageErrorId : undefined}
            onChange={(event) => {
              setAgeError(false);
              setDraft((prev) => ({
                ...prev,
                ageMax: event.target.value ? Number.parseInt(event.target.value, 10) : null,
              }));
            }}
          />
          {ageError ? <small id={ageErrorId} className="sx-filter-error" role="alert">Enter an ending age that is at least the starting age.</small> : null}
        </label>
        {includeKind ? (
          <div className="sx-filter-field">
            <span>Bride or Groom</span>
            <Select3d
              multiple
              name="kind"
              values={draft.kind}
              anyLabel="Any (Bride and Groom)"
              className={inputClass}
              onValuesChange={(kind) => setDraft((prev) => ({ ...prev, kind }))}
            >
              <option value="vadhu">Bride</option>
              <option value="vara">Groom</option>
            </Select3d>
          </div>
        ) : null}
        <div className="sx-filter-field">
          <span>Residence country</span>
          <Select3d
            multiple
            name="country"
            values={draft.country}
            items={countryOptions}
            prefer={fromProfile?.country}
            anyLabel="Any country"
            className={inputClass}
            onValuesChange={(country) => setDraft((prev) => ({ ...prev, country }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Residence state</span>
          <Select3d
            multiple
            name="state"
            values={draft.state}
            items={stateOptions}
            prefer={fromProfile?.state}
            anyLabel="Any state"
            className={inputClass}
            onValuesChange={(state) => {
              const allowed = new Set(cities.filter((row) => state.includes(row.state)).map((row) => row.name));
              setDraft((prev) => ({
                ...prev,
                state,
                city: discover && !state.length ? prev.city : prev.city.filter((item) => allowed.has(item)),
              }));
            }}
          />
        </div>
        <div className="sx-filter-field">
          <span>Residence city</span>
          <Select3d
            multiple
            name="city"
            values={draft.city}
            items={cityOptions}
            prefer={fromProfile?.city}
            disabled={!discover && !draft.state.length}
            anyLabel={discover || draft.state.length ? "Any city" : "Choose a state first"}
            aria-label={
              discover || draft.state.length ? "Residence city" : "Residence city — choose a state first"
            }
            className={inputClass}
            onValuesChange={(city) => setDraft((prev) => ({ ...prev, city }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Religion</span>
          <Select3d
            multiple
            name="religion"
            values={draft.religion}
            items={religionOptions}
            prefer={fromProfile?.religion}
            anyLabel="Any religion"
            className={inputClass}
            onValuesChange={(religion) => setDraft((prev) => ({ ...prev, religion }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Community</span>
          <Select3d
            multiple
            name="community"
            values={draft.community}
            items={communityOptions}
            prefer={fromProfile?.community}
            anyLabel="Any community"
            className={inputClass}
            onValuesChange={(community) => setDraft((prev) => ({ ...prev, community }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Marital status</span>
          <Select3d
            multiple
            name="marital"
            values={draft.marital}
            anyLabel="Any marital status"
            className={inputClass}
            onValuesChange={(marital) => setDraft((prev) => ({ ...prev, marital }))}
          >
            {MARITAL_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </Select3d>
        </div>
        <div className="sx-filter-field">
          <span>Lifestyle</span>
          <Select3d
            multiple
            name="lifestyle"
            values={draft.lifestyle}
            items={lifestyleOptions}
            prefer={fromProfile?.lifestyle}
            anyLabel="Any lifestyle"
            className={inputClass}
            onValuesChange={(lifestyle) => setDraft((prev) => ({ ...prev, lifestyle }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Education</span>
          <Select3d
            multiple
            name="education"
            values={draft.education}
            items={educationOptions}
            prefer={fromProfile?.education}
            anyLabel="Any education"
            className={inputClass}
            onValuesChange={(education) => setDraft((prev) => ({ ...prev, education }))}
          />
        </div>
        <div className="sx-filter-field">
          <span>Income</span>
          <Select3d
            multiple
            name="income"
            values={draft.income}
            items={incomeOptions}
            prefer={fromProfile?.income}
            keepOrder
            letters={false}
            anyLabel="Any income"
            aria-label="Income more than"
            className={inputClass}
            onValuesChange={(income) => setDraft((prev) => ({ ...prev, income }))}
          />
          <small className="sx-filter-hint">Tap Done when finished.</small>
        </div>
        {discover ? (
          <div className="sx-filter-field">
            <span>Sort by</span>
            <Select3d
              name="sort"
              value={draft.sort}
              className={inputClass}
              onChange={(event) => setDraft((prev) => ({ ...prev, sort: event.target.value }))}
            >
              {DISCOVER_SORTS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select3d>
          </div>
        ) : null}
        {sort != null ? (
          <label>
            <span>Sort by</span>
            <Select3d
              name="sort"
              value={sort}
              className={inputClass}
              onChange={(event) => onSortChange?.(event.target.value)}
            >
              <option value="newest">Recently created</option>
              <option value="oldest">Oldest first</option>
              <option value="active">Recently active</option>
              <option value="inactive">Most inactive</option>
              <option value="age_asc">Age, youngest</option>
              <option value="age_desc">Age, oldest</option>
              <option value="place">Place</option>
              <option value="name">Name</option>
            </Select3d>
          </label>
        ) : null}
        {audience != null ? (
          <label>
            <span>Membership</span>
            <Select3d
              name="audience"
              value={audience}
              className={inputClass}
              onChange={(event) => onAudienceChange?.(event.target.value)}
            >
              <option value="any">Any membership</option>
              <option value="subscribed">Subscribed</option>
              <option value="unsubscribed">Unsubscribed</option>
            </Select3d>
          </label>
        ) : null}
        {login != null ? (
          <label>
            <span>Last login</span>
            <Select3d
              name="login"
              value={login}
              className={inputClass}
              onChange={(event) => onLoginChange?.(event.target.value)}
            >
              <option value="any">Any login</option>
              <option value="active">Active (logged in recently)</option>
              <option value="inactive">Inactive (long since last login)</option>
            </Select3d>
          </label>
        ) : null}
        {fields != null ? (
          <label>
            <span>Profile fields</span>
            <Select3d
              name="fields"
              value={fields}
              className={inputClass}
              onChange={(event) => onFieldsChange?.(event.target.value)}
            >
              <option value="any">Any completeness</option>
              <option value="mandatory">Mandatory complete</option>
              <option value="all">All fields complete</option>
              <option value="mandatory_gap">Mandatory missing</option>
              <option value="optional_gap">Optional missing</option>
            </Select3d>
          </label>
        ) : null}
      </div>
      {discover ? actions : null}
    </form>
  );
}
