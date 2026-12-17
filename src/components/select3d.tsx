"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type CSSProperties,
  type SelectHTMLAttributes,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { preferListedItems } from "@/lib/profile/form-lists";
import { btnGold } from "@/lib/ui/classes";
import { placeSelectMenu } from "@/lib/ui/place-float";

type Item = { value: string; label: string; disabled?: boolean };

/** Long lists on phone and laptop get find + letter chips. */
const LETTER_THRESHOLD = 8;

function readOptions(children: ReactNode): Item[] {
  const items: Item[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child) || child.type !== "option") return;
    const props = child.props as { value?: string | number; children?: ReactNode; disabled?: boolean };
    const label = Children.toArray(props.children).join("").trim();
    items.push({
      value: props.value != null ? String(props.value) : label,
      label: label || String(props.value ?? ""),
      disabled: Boolean(props.disabled),
    });
  });
  return items;
}

function fromItems(items: string[]): Item[] {
  return items.map((item) => ({ value: item, label: item }));
}

/** First letter used for A–Z jump (skip "More than", currency marks, etc.). */
let signalSeq = 0;
const nextSignal = () => ++signalSeq;

export function selectLetterKey(label: string): string {
  const cleaned = label
    .replace(/^(more|greater)\s+than\s+/i, "")
    .replace(/^up to\s+/i, "")
    .replace(/^above\s+/i, "")
    .replace(/^[₹$€£]\s*/u, "")
    .trim();
  const ch = cleaned.charAt(0).toUpperCase();
  if (/[0-9]/.test(ch)) return "#";
  if (/[A-Z]/.test(ch)) return ch;
  return "";
}

/** Compact letter groups so chips fit without a dense A–Z wall. */
export const SELECT_LETTER_BANDS = [
  { id: "#", label: "0–9", match: (key: string) => key === "#" },
  { id: "A-F", label: "A–F", match: (key: string) => key >= "A" && key <= "F" },
  { id: "G-L", label: "G–L", match: (key: string) => key >= "G" && key <= "L" },
  { id: "M-R", label: "M–R", match: (key: string) => key >= "M" && key <= "R" },
  { id: "S-Z", label: "S–Z", match: (key: string) => key >= "S" && key <= "Z" },
] as const;

export function selectLetterBand(label: string): string {
  const key = selectLetterKey(label);
  if (!key) return "";
  for (const band of SELECT_LETTER_BANDS) {
    if (band.match(key)) return band.id;
  }
  return "";
}

export function Select3d({
  name,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  className = "",
  children,
  id,
  multiple = false,
  values,
  onValuesChange,
  anyLabel,
  items,
  prefer,
  keepOrder = false,
  letters,
  "aria-label": ariaLabel,
}: SelectHTMLAttributes<HTMLSelectElement> & {
  multiple?: boolean;
  values?: string[];
  onValuesChange?: (next: string[]) => void;
  anyLabel?: string;
  items?: string[];
  prefer?: string[];
  keepOrder?: boolean;
  /** true = always, false = never, omit = auto when many options with varied letters */
  letters?: boolean;
}) {
  const options = useMemo(() => {
    const rows = items ? fromItems(items) : readOptions(children);
    const listed = multiple ? rows.filter((row) => row.value !== "") : rows;
    const ordered = preferListedItems(listed, prefer, !keepOrder);
    const kept = value != null ? String(value) : String(defaultValue ?? "");
    if (!multiple && kept && !ordered.some((row) => row.value === kept)) {
      return [{ value: kept, label: kept }, ...ordered];
    }
    return ordered;
  }, [items, children, multiple, prefer, keepOrder, value, defaultValue]);
  const reactId = useId();
  const listId = `${reactId}-list`;
  const shellRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const mounted = useMounted();
  const [menuStyle, setMenuStyle] = useState<CSSProperties>();
  const [sheet, setSheet] = useState(false);
  const [active, setActive] = useState(0);
  const [inner, setInner] = useState(String(defaultValue ?? value ?? ""));
  const [innerList, setInnerList] = useState<string[]>(values ?? []);
  const [letter, setLetter] = useState("");
  const [query, setQuery] = useState("");
  const current = value != null ? String(value) : inner;
  const picked = values ?? innerList;
  const pickedSet = useMemo(() => new Set(picked), [picked]);
  const selected = useMemo(() => options.find((item) => item.value === current), [options, current]);
  const selectedMany = useMemo(() => options.filter((item) => pickedSet.has(item.value)), [options, pickedSet]);
  const choiceCount = options.filter((item) => item.value).length;

  const liveBands = useMemo(() => {
    const keys = new Set<string>();
    for (const item of options) {
      if (!item.value) continue;
      const band = selectLetterBand(item.label);
      if (band) keys.add(band);
    }
    return SELECT_LETTER_BANDS.filter((band) => keys.has(band.id));
  }, [options]);

  const showFind = letters === true || choiceCount >= LETTER_THRESHOLD;
  const showLetters =
    letters === true || (letters !== false && choiceCount >= LETTER_THRESHOLD && liveBands.length >= 2);
  const richMenu = multiple || showFind || showLetters;


  const [seenValue, setSeenValue] = useState(value);
  if (seenValue !== value) {
    setSeenValue(value);
    if (value != null) setInner(String(value));
  }

  const [seenValues, setSeenValues] = useState(values);
  if (seenValues !== values) {
    setSeenValues(values);
    if (values) setInnerList(values);
  }

  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open) {
      setActive(0);
    } else {
      setLetter("");
      setQuery("");
    }
  }
  if (!open && (menuStyle || sheet)) {
    setMenuStyle(undefined);
    setSheet(false);
  }

  useEffect(() => {
    if (!open) return;
    function onDoc(event: MouseEvent) {
      const node = event.target as Node;
      if (triggerRef.current?.contains(node) || menuRef.current?.contains(node)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const laptop = window.matchMedia("(min-width: 821px)").matches;
      setSheet(richMenu && !laptop);
      setMenuStyle(
        placeSelectMenu(el, {
          rich: richMenu,
          minWidth: richMenu ? (laptop ? 22 * 16 : 17 * 16) : laptop ? 15 * 16 : undefined,
          maxWidth: richMenu ? (laptop ? 34 * 16 : undefined) : laptop ? 24 * 16 : undefined,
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
  }, [open, richMenu]);

  /** Custom menu updates never fire native select change; bubble so parent forms can mark dirty. */
  function bubbleFormSignal() {
    const root = shellRef.current;
    if (!root) return;
    // React form onChange only tracks real form controls — not events from a plain div.
    // Use an unnamed hidden probe so we never re-enter the native <select> onChange → emit loop.
    let probe = root.querySelector<HTMLInputElement>('input[data-select3d-signal="1"]');
    if (!probe) {
      probe = document.createElement("input");
      probe.type = "hidden";
      probe.dataset.select3dSignal = "1";
      root.appendChild(probe);
    }
    probe.value = String(nextSignal());
    probe.dispatchEvent(new Event("input", { bubbles: true }));
    probe.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function emit(next: string) {
    flushSync(() => {
      setInner(next);
      onChange?.({
        target: { name: name ?? "", value: next },
        currentTarget: { name: name ?? "", value: next },
      } as ChangeEvent<HTMLSelectElement>);
    });
    bubbleFormSignal();
  }

  function emitList(next: string[]) {
    setInnerList(next);
    onValuesChange?.(next);
    // Hidden inputs mount on the next paint; notify after so form onChange can see them.
    queueMicrotask(() => bubbleFormSignal());
  }

  function closeMenu() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function choose(item: Item) {
    if (item.disabled) return;
    if (multiple) {
      emitList(pickedSet.has(item.value) ? picked.filter((row) => row !== item.value) : [...picked, item.value]);
      return;
    }
    emit(item.value);
    closeMenu();
  }

  function chooseAny() {
    emitList([]);
    closeMenu();
  }

  function onTriggerKey(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpen(true);
    }
  }

  const needle = query.trim().toLowerCase();
  const shown = useMemo(() => {
    return options.filter((item) => {
      if (!item.value && multiple) return false;
      if (needle && !item.label.toLowerCase().includes(needle)) return false;
      if (showLetters && letter && selectLetterBand(item.label) !== letter) return false;
      return true;
    });
  }, [options, showLetters, letter, needle, multiple]);

  function pickBand(next: string) {
    setLetter(next);
    setActive(0);
  }

  function onMenuKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => Math.min(shown.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = shown[active];
      if (item) choose(item);
    }
  }

  const multiLabel =
    selectedMany.length === 0
      ? anyLabel || "Any"
      : selectedMany.length <= 2
        ? selectedMany.map((item) => item.label).join(", ")
        : `${selectedMany.length} chosen`;

  return (
    <div
      ref={shellRef}
      className={`select-3d${disabled ? " is-disabled" : ""}${multiple ? " is-multi" : ""}${open ? " is-open" : ""}`}
    >
      {multiple
        ? picked.map((item) => <input key={item} type="hidden" name={name} value={item} />)
        : (
            <select
              id={id}
              className="select-3d-native"
              tabIndex={-1}
              aria-hidden
              name={name}
              required={required}
              disabled={disabled}
              value={current}
              onChange={(event) => emit(event.target.value)}
            >
              {options.map((item) => (
                <option key={`${item.value}:${item.label}`} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
      <button
        ref={triggerRef}
        type="button"
        className={`select-3d-trigger ${className}`.trim()}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-multiselectable={multiple || undefined}
        onClick={() => {
          if (disabled) return;
          setOpen((next) => !next);
        }}
        onKeyDown={onTriggerKey}
      >
        <span className={multiple ? (selectedMany.length ? undefined : "is-placeholder") : selected?.label ? undefined : "is-placeholder"}>
          {multiple ? multiLabel : selected?.label || "Select"}
        </span>
        <i aria-hidden />
      </button>
      {open && mounted && menuStyle
        ? createPortal(
            <>
              {sheet ? (
                <button
                  type="button"
                  className="select-3d-scrim"
                  aria-label="Close choices"
                  onClick={closeMenu}
                />
              ) : null}
              <div
                ref={menuRef}
                id={listId}
                className={`select-3d-menu${multiple ? " is-multi" : ""}${richMenu ? " has-tools" : ""}${sheet ? " is-sheet" : ""}`}
                role="listbox"
                aria-label={ariaLabel}
                style={menuStyle}
                onKeyDown={onMenuKey}
              >
                {showFind ? (
                  <input
                    className="select-3d-find"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setActive(0);
                    }}
                    placeholder="Type to find"
                    aria-label="Type to find"
                  />
                ) : null}
                {showLetters ? (
                  <div className="select-3d-letters" role="group" aria-label="Starts with">
                    <button type="button" className={!letter ? "is-on" : ""} onClick={() => pickBand("")}>
                      All
                    </button>
                    {liveBands.map((band) => (
                      <button
                        key={band.id}
                        type="button"
                        className={letter === band.id ? "is-on" : ""}
                        onClick={() => pickBand(band.id)}
                      >
                        {band.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="select-3d-options">
                  {multiple ? (
                    <button
                      type="button"
                      className={`select-3d-option select-3d-any${picked.length === 0 ? " is-on" : ""}`}
                      onClick={chooseAny}
                    >
                      <em className="select-3d-tick" aria-hidden>
                        ✓
                      </em>
                      {anyLabel || "Any"}
                    </button>
                  ) : null}
                  {shown.length ? (
                    shown.map((item, index) => (
                      <button
                        key={item.value}
                        type="button"
                        role="option"
                        disabled={item.disabled}
                        aria-selected={multiple ? pickedSet.has(item.value) : item.value === current}
                        className={`select-3d-option${multiple && pickedSet.has(item.value) ? " is-on" : ""}${!multiple && item.value === current ? " is-on" : ""}${index === active ? " is-active" : ""}`}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => choose(item)}
                      >
                        {multiple ? (
                          <em className="select-3d-tick" aria-hidden>
                            ✓
                          </em>
                        ) : null}
                        {item.label}
                      </button>
                    ))
                  ) : (
                    <p className="select-3d-empty">
                      {needle || letter ? "No matches" : "No choices"}
                    </p>
                  )}
                </div>
                {richMenu ? (
                  <div className="select-3d-actions">
                    <button type="button" className={`select-3d-done ${btnGold}`} onClick={closeMenu}>
                      Done
                    </button>
                  </div>
                ) : null}
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
