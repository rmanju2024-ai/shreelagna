"use client";

import { PEOPLE_SORTS, type PeopleSortId } from "@/lib/desk/people-sort";
import { btnPrimary, inputClass } from "@/lib/ui/classes";

const PEOPLE_STATES = [
  { id: "", label: "All statuses" },
  { id: "active", label: "Live" },
  { id: "hidden", label: "Hidden" },
  { id: "on_hold", label: "On hold" },
  { id: "draft", label: "Draft" },
  { id: "pending_review", label: "In review" },
  { id: "married", label: "Marriage fixed" },
  { id: "banned", label: "Closed" },
] as const;

export function PeopleToolbar({ q, sort, status }: { q: string; sort: PeopleSortId; status: string }) {
  return (
    <form className="desk-file-search has-sort" action="/desk/people" method="get">
      <label>
        Name, member ID, or profile id
        <input name="q" className={inputClass} defaultValue={q} placeholder="Name or SL0100003" autoComplete="off" />
      </label>
      <label>
        Status
        <select
          name="status"
          className={inputClass}
          defaultValue={status}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {PEOPLE_STATES.map((item) => (
            <option key={item.id || "all"} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Sort
        <select
          name="sort"
          className={inputClass}
          defaultValue={sort}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          {PEOPLE_SORTS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <button className={btnPrimary} type="submit">
        Search
      </button>
    </form>
  );
}
