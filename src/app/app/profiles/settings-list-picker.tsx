"use client";

import { useId, useMemo, useRef, useState } from "react";
import { btnGhost, btnGold } from "@/lib/ui/classes";

export function SettingsListPicker({
  name,
  label,
  help,
  options,
  saved,
  picked,
  onChange,
}: {
  name: string;
  label: string;
  help: string;
  options: string[];
  saved: string[];
  picked: string[];
  onChange: (values: string[]) => void;
}) {
  const id = useId();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const summaryRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  // Existing choices may predate the current catalog. Let members see and remove those too.
  const items = useMemo(
    () => [...new Set([...options, ...saved])].sort((a, b) => a.localeCompare(b)),
    [options, saved],
  );
  const needle = query.trim().toLocaleLowerCase();
  const shown = needle ? items.filter((item) => item.toLocaleLowerCase().includes(needle)) : items;

  function finishSelection() {
    if (detailsRef.current) detailsRef.current.open = false;
    setQuery("");
    summaryRef.current?.focus();
  }

  return (
    <div className="hope-picker field-3d">
      {picked.map((value) => <input key={value} type="hidden" name={name} value={value} />)}
      <details ref={detailsRef}>
        <summary ref={summaryRef} className="hope-picker-trigger settings-picker-trigger" aria-describedby={`${id}-help`}>
          <span className="min-w-0 font-semibold">{label}</span>
          <span className="hope-picker-action shrink-0">{picked.length} selected</span>
          {picked.length > 0 && (
            <span className="hope-chips">
              {picked.map((value) => <em key={value}>{value}</em>)}
            </span>
          )}
        </summary>
        <div className="hope-dialog mt-2">
          <input
            type="search"
            className="hope-dialog-find min-h-11"
            aria-label={`Find options: ${label}`}
            placeholder="Type to find"
            style={{ fontSize: "1rem" }}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault();
            }}
          />
          <div className="hope-dialog-list max-h-60 content-start" role="group" aria-label={label}>
            {shown.length ? shown.map((item) => {
              const checked = picked.includes(item);
              return (
                <label key={item} className={checked ? "is-on min-h-11" : "min-h-11"}>
                  <input
                    type="checkbox"
                    className="shrink-0"
                    checked={checked}
                    onChange={() => onChange(checked ? picked.filter((value) => value !== item) : [...picked, item])}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{item}</span>
                </label>
              );
            }) : (
              <p className="m-2 text-sm" role="status">{needle ? "No matching options." : "No options available."}</p>
            )}
          </div>
          <div className="hope-dialog-actions">
            <button type="button" className={`hope-dialog-cancel min-h-11 ${btnGhost}`} onClick={() => onChange([])} disabled={!picked.length}>
              Clear choices
            </button>
            <button type="button" className={`hope-dialog-done min-h-11 min-w-20 font-semibold ${btnGold}`} onClick={finishSelection}>
              Done
            </button>
          </div>
        </div>
      </details>
      <p id={`${id}-help`} className="hope-picker-note">{help}</p>
    </div>
  );
}
