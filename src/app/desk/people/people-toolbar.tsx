"use client";

import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { PEOPLE_SORTS, type PeopleSortId } from "@/lib/desk/people-sort";
import { btnPrimary, inputClass } from "@/lib/ui/classes";
import { useState } from "react";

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

function SoftSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
}) {
  const [current, setCurrent] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setCurrent(value);
  }
  return (
    <label>
      {label}
      <select
        name={name}
        className={inputClass}
        value={current}
        onChange={(event) => {
          setCurrent(event.currentTarget.value);
          event.currentTarget.form?.requestSubmit();
        }}
      >
        {options.map((item) => (
          <option key={item.id || "all"} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PeopleToolbar({ q, sort, status }: { q: string; sort: PeopleSortId; status: string }) {
  return (
    <DeskFilterForm className="desk-file-search has-sort" action="/desk/people">
      <label>
        Name, member ID, or profile id
        <input name="q" className={inputClass} defaultValue={q} placeholder="Name or SL0100003" autoComplete="off" />
      </label>
      <SoftSelect name="status" label="Status" value={status} options={PEOPLE_STATES} />
      <SoftSelect name="sort" label="Sort" value={sort} options={PEOPLE_SORTS} />
      <button className={btnPrimary} type="submit">
        Search
      </button>
    </DeskFilterForm>
  );
}
