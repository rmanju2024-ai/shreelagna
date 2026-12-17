"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";

import { FieldHelp } from "@/app/app/profiles/field-help";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { SELECT_LETTER_BANDS, selectLetterBand } from "@/components/select3d";
import { compareLabel, preferListedItems } from "@/lib/profile/form-lists";
import { btnGhost, btnGold } from "@/lib/ui/classes";
import { placeSelectMenu } from "@/lib/ui/place-float";

type Option = { value: string; label: string };

function toOptions(options: Option[] | string[], alphabetize = true, prefer: readonly string[] = []): Option[] {
  const seen = new Set<string>();
  const items = (options ?? [])
    .map((o) => {
      if (typeof o === "string") return { value: o, label: o };
      const value = String(o?.value ?? o?.label ?? "");
      const label = String(o?.label ?? o?.value ?? "");
      return { value, label };
    })
    .filter((item) => {
      if (!item.value) return false;
      if (seen.has(item.value)) return false;
      seen.add(item.value);
      return true;
    });
  return preferListedItems(alphabetize ? items.sort((a, b) => compareLabel(a.label, b.label)) : items, prefer, alphabetize);
}

let signalSeq = 0;
const nextSignal = () => ++signalSeq;

export function HopePicker({
  label,
  name,
  options,
  selected = [],
  anyValue,
  anyLabel,
  className = "",
  alphabetize = true,
  prefer,
  help,
  disabled = false,
  disabledHint,
  onChange,
}: {
  label: string;
  name: string;
  options: Option[] | string[];
  selected?: string[] | null;
  anyValue?: string;
  anyLabel?: string;
  className?: string;
  alphabetize?: boolean;
  prefer?: string[];
  help?: string;
  disabled?: boolean;
  disabledHint?: string;
  onChange?: (values: string[]) => void;
}) {
  const anyText = anyLabel ?? anyValue ?? "Any";
  const items = useMemo(
    () => toOptions(options, alphabetize, prefer).filter((o) => !anyValue || o.value !== anyValue),
    [options, anyValue, alphabetize, prefer],
  );
  const start = selected?.length ? [...new Set(selected)] : anyValue ? [anyValue] : [];
  const [picked, setPicked] = useState<string[]>(start);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [letter, setLetter] = useState("");
  const [draft, setDraft] = useState<string[]>(start);
  const mounted = useMounted();
  const [panelStyle, setPanelStyle] = useState<CSSProperties>();
  const [sheet, setSheet] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);


  const draftSet = useMemo(() => new Set(draft), [draft]);
  const needle = query.trim().toLowerCase();
  const liveBands = useMemo(() => {
    const keys = new Set<string>();
    for (const item of items) {
      const band = selectLetterBand(item.label);
      if (band) keys.add(band);
    }
    return SELECT_LETTER_BANDS.filter((band) => keys.has(band.id));
  }, [items]);
  const showFind = items.length >= 8;
  const showLetters = items.length >= 8 && liveBands.length >= 2;
  const shown = items.filter((item) => {
    if (needle && !item.label.toLowerCase().includes(needle)) return false;
    if (showLetters && letter && selectLetterBand(item.label) !== letter) return false;
    return true;
  });
  const anyOn = Boolean(anyValue && draftSet.has(anyValue));

  /** Portaled checkboxes never bubble into the parent form; signal dirty like Select3d. */
  function bubbleFormSignal() {
    const root = rootRef.current;
    if (!root) return;
    let probe = root.querySelector<HTMLInputElement>('input[data-hope-signal="1"]');
    if (!probe) {
      probe = document.createElement("input");
      probe.type = "hidden";
      probe.dataset.hopeSignal = "1";
      root.appendChild(probe);
    }
    probe.value = String(nextSignal());
    probe.dispatchEvent(new Event("input", { bubbles: true }));
    probe.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function commit(next: string[]) {
    setDraft(next);
    setPicked(next);
    onChange?.(next);
    queueMicrotask(() => bubbleFormSignal());
  }

  function openDialog() {
    if (disabled) return;
    setDraft(picked.length ? picked : anyValue ? [anyValue] : []);
    setQuery("");
    setLetter("");
    setOpen(true);
  }

  function toggle(value: string) {
    const cur = draft;
    const next =
      anyValue && value === anyValue
        ? anyOn
          ? []
          : [anyValue]
        : (() => {
            const withoutAny = anyValue ? cur.filter((v) => v !== anyValue) : cur;
            return withoutAny.includes(value)
              ? withoutAny.filter((v) => v !== value)
              : [...withoutAny, value];
          })();
    commit(next);
  }

  function chooseAny() {
    if (!anyValue) return;
    commit([anyValue]);
  }

  function clearDraft() {
    commit([]);
  }

  function apply() {
    commit(draft.length ? draft : anyValue ? [anyValue] : []);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onDoc(e: MouseEvent) {
      const node = e.target as Node;
      if (rootRef.current?.contains(node) || dialogRef.current?.contains(node)) return;
      apply();
    }
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDoc);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDoc);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- apply reads draft, which is already a dependency
  }, [open, draft]);

  if (!open && (panelStyle || sheet)) {
    setPanelStyle(undefined);
    setSheet(false);
  }

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const laptop = window.matchMedia("(min-width: 821px)").matches;
      setSheet(!laptop);
      setPanelStyle(
        placeSelectMenu(el, {
          rich: true,
          minWidth: laptop ? 24 * 16 : 18 * 16,
          maxWidth: laptop ? 34 * 16 : undefined,
        }),
      );
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const submitted = open ? draft : picked;
  const chips = picked.map((value) =>
    value === anyValue ? anyText : (items.find((o) => o.value === value)?.label ?? value),
  );

  return (
    <div ref={rootRef} className={`hope-picker field-3d ${className}${disabled ? " is-disabled" : ""}${open ? " is-open" : ""}`}>
      <span className="field-3d-label">
        <FieldMark label={label} />
        {label}
        {help ? <FieldHelp text={help} /> : null}
      </span>
      {submitted.map((value) => (
        <input key={value} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name={`${name}__joined`} value={submitted.join("|")} />
      <div className="hope-picker-row">
        <button ref={triggerRef} type="button" className="hope-picker-trigger" onClick={openDialog} disabled={disabled}>
          <span className="hope-chips">
            {chips.length ? (
              chips.map((c) => <em key={c}>{c}</em>)
            ) : (
              <em>Nothing chosen</em>
            )}
          </span>
          <span className="hope-picker-action">{disabled ? "Locked" : "Choose"}</span>
        </button>
      </div>
      {disabled && disabledHint ? <p className="hope-picker-note">{disabledHint}</p> : null}
      {open && mounted && panelStyle
        ? createPortal(
            <>
              {sheet ? (
                <button type="button" className="select-3d-scrim" aria-label="Close choices" onClick={() => setOpen(false)} />
              ) : null}
            <div
              ref={dialogRef}
              className={`hope-dialog${sheet ? " is-sheet" : ""}`}
              role="dialog"
              aria-label={label}
              style={panelStyle}
            >
              <div className="hope-dialog-bar">
                <h3>{label}</h3>
                <p>Tick several</p>
                <div className="hope-dialog-quick">
                  {anyValue ? (
                    <button type="button" className={anyOn ? "is-on" : undefined} onClick={chooseAny}>
                      {anyText}
                    </button>
                  ) : null}
                  <button type="button" onClick={clearDraft}>
                    Clear
                  </button>
                </div>
              </div>
              {showFind ? (
                <input
                  className="hope-dialog-find"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Type to find"
                  aria-label={`Find ${label}`}
                />
              ) : null}
              {showLetters ? (
                <div className="select-3d-letters" role="group" aria-label="Starts with">
                  <button type="button" className={!letter ? "is-on" : ""} onClick={() => setLetter("")}>
                    All
                  </button>
                  {liveBands.map((band) => (
                    <button
                      key={band.id}
                      type="button"
                      className={letter === band.id ? "is-on" : ""}
                      onClick={() => setLetter(band.id)}
                    >
                      {band.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="hope-dialog-list">
                {shown.length ? (
                  shown.map((item) => (
                    <label key={item.value} className={draftSet.has(item.value) ? "is-on" : undefined}>
                      <input
                        type="checkbox"
                        checked={draftSet.has(item.value)}
                        onChange={() => toggle(item.value)}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))
                ) : (
                  <p className="select-3d-empty">{letter || needle ? "No matches" : "No choices"}</p>
                )}
              </div>
              <div className="hope-dialog-actions">
                <button type="button" className={`hope-dialog-cancel ${btnGhost}`} onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="button" className={`hope-dialog-done ${btnGold}`} onClick={apply}>
                  Done
                </button>
              </div>
            </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
