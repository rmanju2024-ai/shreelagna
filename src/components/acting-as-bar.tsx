"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { setActiveProfile } from "@/app/app/profiles/actions";
import {
  actingAsBarVisible,
  type ActingAsProfile,
} from "@/lib/profile/acting-as";
import { endNavProgress, startNavProgress } from "@/lib/nav/progress";

export function ActingAsBarClient({
  active,
  others,
}: {
  active: ActingAsProfile;
  others: ActingAsProfile[];
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [open, setOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const menuId = useId();
  const visible = actingAsBarVisible(pathname);

  const next =
    pathname + (search?.toString() ? `?${search.toString()}` : "");

  const busy = pending || Boolean(switchingTo);

  useEffect(() => {
    setPortalHost(document.body);
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 820px)");
    const sync = () => setMobileMenu(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setSwitchingTo(null);
    setOpen(false);
    endNavProgress();
  }, [active.id]);

  useEffect(() => {
    if (pending || !switchingTo) return;
    // Transition finished but layout props may lag — drop the veil so mobile is not stuck.
    const timer = window.setTimeout(() => {
      setSwitchingTo(null);
      endNavProgress();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [pending, switchingTo]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pickProfile(profile: ActingAsProfile) {
    setOpen(false);
    setSwitchingTo(profile.name);
    startNavProgress();
    const fd = new FormData();
    fd.set("id", profile.id);
    fd.set("next", next);
    startTransition(() => {
      void setActiveProfile(fd);
    });
  }

  if (!visible) return null;

  const who = [active.name, active.kind, active.code].filter(Boolean).join(" · ");

  const menu =
    open && !busy ? (
      <ul
        ref={menuRef}
        id={menuId}
        className="acting-as-bar-menu"
        role="listbox"
        aria-label="Switch profile"
      >
        {others.map((profile) => (
          <li key={profile.id} role="option">
            <button
              type="button"
              className="acting-as-bar-option"
              onClick={() => pickProfile(profile)}
            >
              <strong>{profile.name}</strong>
              <span>
                {profile.kind}
                {profile.code ? ` · ${profile.code}` : ""}
              </span>
            </button>
          </li>
        ))}
        <li>
          <a className="acting-as-bar-home" href="/?pick=1" onClick={() => setOpen(false)}>
            Manage on Home
          </a>
        </li>
      </ul>
    ) : null;

  const veil = busy ? (
    <div className="acting-as-bar-veil" role="status" aria-live="polite">
      <span>Switching to {switchingTo ?? "profile"}…</span>
    </div>
  ) : null;

  return (
    <div className={`acting-as-bar${busy ? " is-switching" : ""}`} ref={rootRef}>
      <div className="acting-as-bar-inner">
        <p className="acting-as-bar-copy">
          <span className="acting-as-bar-kicker">Acting as</span>
          {busy ? (
            <span className="acting-as-bar-who">
              Switching to {switchingTo ?? "profile"}…
            </span>
          ) : (
            <span className="acting-as-bar-who" title={who}>
              {active.name}
              <span className="acting-as-bar-meta">
                {" "}
                · {active.kind}
                {active.code ? ` · ${active.code}` : ""}
              </span>
            </span>
          )}
        </p>
        {others.length ? (
          <div className="acting-as-bar-switch">
            <button
              type="button"
              className="acting-as-bar-toggle"
              aria-expanded={open && !busy}
              aria-controls={menuId}
              disabled={busy}
              onClick={() => setOpen((value) => !value)}
            >
              {busy ? "Switching…" : "Switch"}
            </button>
            {mobileMenu && portalHost ? createPortal(menu, portalHost) : menu}
          </div>
        ) : null}
      </div>
      {veil ? (portalHost ? createPortal(veil, portalHost) : veil) : null}
    </div>
  );
}
