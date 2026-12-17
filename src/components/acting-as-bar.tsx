"use client";

import Link from "next/link";
import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { setActiveProfile } from "@/app/app/profiles/actions";
import {
  actingAsBarVisible,
  type ActingAsProfile,
} from "@/lib/profile/acting-as";
import { profileSwitchReturnPath } from "@/lib/profile/switch-return";
import { endNavProgress, startNavProgress } from "@/lib/nav/progress";

function SwitchPendingWatcher({
  name,
  onPending,
}: {
  name: string;
  onPending: (name: string) => void;
}) {
  const { pending } = useFormStatus();
  useEffect(() => {
    if (pending) onPending(name);
  }, [pending, name, onPending]);
  return null;
}

export function ActingAsBarClient({
  active,
  others,
}: {
  active: ActingAsProfile;
  others: ActingAsProfile[];
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [shownActive, setShownActive] = useState(active);
  const [shownOthers, setShownOthers] = useState(others);
  const portalHost = useMounted() ? document.body : null;
  const [menuBox, setMenuBox] = useState<{ top: number; right: number; width: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const reactId = useId().replace(/:/g, "");
  const menuId = `acting-as-${reactId}`;
  const visible = actingAsBarVisible(pathname);

  const next = profileSwitchReturnPath(
    pathname + (search?.toString() ? `?${search.toString()}` : ""),
    "/browse",
  );

  const busy = Boolean(switchingTo);

  const [seenActing, setSeenActing] = useState({ active, others });
  if (seenActing.active !== active || seenActing.others !== others) {
    setSeenActing({ active, others });
    setShownActive(active);
    setShownOthers(others);
    setSwitchingTo(null);
    setOpen(false);
  }
  useEffect(() => {
    endNavProgress();
  }, [active, others]);

  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setOpen(false);
  }

  // Warm the post-switch destination while the menu is open.
  useEffect(() => {
    if (!open && !busy) return;
    try {
      router.prefetch(next);
    } catch {
      /* ignore */
    }
  }, [open, busy, next, router]);

  if (!open && menuBox) setMenuBox(null);

  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const node = toggleRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const mobile =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(max-width: 820px)").matches
          : window.innerWidth <= 820;
      const gutter = mobile ? 12 : 12;
      const width = mobile
        ? Math.min(window.innerWidth - gutter * 2, 22 * 16)
        : Math.min(18 * 16, window.innerWidth - gutter * 2);
      // Always drop under the Switch control (top-right) — never a bottom sheet over the dock.
      setMenuBox({
        top: Math.max(gutter, rect.bottom + 6),
        right: Math.max(gutter, window.innerWidth - rect.right),
        width,
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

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

  if (!visible) return null;

  const who = [shownActive.name, shownActive.kind, shownActive.code].filter(Boolean).join(" · ");
  const canSwitch = shownOthers.length > 0;

  function beginSwitch(profile: ActingAsProfile) {
    // Optimistic chip swap — no full-screen veil. Page data catches up via revalidate.
    setShownActive(profile);
    setShownOthers([shownActive, ...shownOthers.filter((row) => row.id !== profile.id)]);
    setSwitchingTo(profile.name);
    startNavProgress();
    setOpen(false);
  }

  const menu =
    open && !busy && portalHost && menuBox ? (
      <div
        ref={menuRef}
        id={menuId}
        className="acting-as-bar-menu is-anchored"
        style={{
          top: menuBox.top,
          right: menuBox.right,
          width: menuBox.width,
          maxHeight: `min(50dvh, calc(100dvh - ${menuBox.top + 72}px))`,
        }}
        role="listbox"
        aria-label="Switch profile"
      >
        <p className="acting-as-bar-menu-title">Switch profile</p>
        <ul className="acting-as-bar-menu-list">
          {others.map((profile) => {
            const formId = `${menuId}-${profile.id}`;
            return (
              <li key={profile.id} role="option" aria-selected={false}>
                <button
                  type="submit"
                  form={formId}
                  className="acting-as-bar-option"
                  disabled={busy}
                >
                  <strong>{profile.name}</strong>
                  <span>
                    {profile.kind}
                    {profile.code ? ` · ${profile.code}` : ""}
                  </span>
                </button>
              </li>
            );
          })}
          <li>
            <Link className="acting-as-bar-home" href="/?pick=1" onClick={() => setOpen(false)}>
              Manage on Home
            </Link>
          </li>
        </ul>
      </div>
    ) : null;

  return (
    <div className={`acting-as-bar${busy ? " is-switching" : ""}`} ref={rootRef}>
      {/* Forms use server `others` so submit targets stay mounted during optimistic swap. */}
      <div className="acting-as-bar-forms" hidden aria-hidden>
        {others.map((profile) => {
          const formId = `${menuId}-${profile.id}`;
          return (
            <form
              key={profile.id}
              id={formId}
              action={setActiveProfile}
              data-nav-progress=""
              onSubmit={() => beginSwitch(profile)}
            >
              <input type="hidden" name="id" value={profile.id} />
              <input type="hidden" name="next" value={next} />
              <SwitchPendingWatcher name={profile.name} onPending={setSwitchingTo} />
            </form>
          );
        })}
      </div>
      <div className="acting-as-bar-inner">
        <div className="acting-as-bar-copy">
          <span className="acting-as-bar-kicker">Acting as</span>
          {canSwitch ? (
            <button
              type="button"
              className="acting-as-bar-who-btn"
              aria-expanded={open}
              aria-controls={menuId}
              title={`${who}. Tap to switch profile`}
              onClick={() => setOpen((value) => !value)}
            >
              <span className="acting-as-bar-who" aria-live="polite">
                {shownActive.name}
                <span className="acting-as-bar-meta">
                  {" "}
                  · {shownActive.kind}
                  {shownActive.code ? ` · ${shownActive.code}` : ""}
                </span>
              </span>
            </button>
          ) : (
            <span className="acting-as-bar-who" title={who}>
              {shownActive.name}
              <span className="acting-as-bar-meta">
                {" "}
                · {shownActive.kind}
                {shownActive.code ? ` · ${shownActive.code}` : ""}
              </span>
            </span>
          )}
          {busy && switchingTo ? (
            <span className="acting-as-bar-switch-status" aria-live="polite">
              Switching to {switchingTo}
            </span>
          ) : null}
        </div>
        {canSwitch ? (
          <div className="acting-as-bar-switch">
            <button
              ref={toggleRef}
              type="button"
              className="acting-as-bar-toggle"
              aria-expanded={open && !busy}
              aria-controls={menuId}
              disabled={busy}
              onClick={() => setOpen((value) => !value)}
            >
              {busy ? "Switching…" : open ? "Done" : "Switch"}
            </button>
          </div>
        ) : null}
      </div>
      {menu && portalHost ? createPortal(menu, portalHost) : null}
    </div>
  );
}
