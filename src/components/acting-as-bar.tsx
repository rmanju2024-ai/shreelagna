"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { setActiveProfile } from "@/app/app/profiles/actions";
import {
  actingAsBarVisible,
  type ActingAsProfile,
} from "@/lib/profile/acting-as";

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
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const visible = actingAsBarVisible(pathname);

  const next =
    pathname + (search?.toString() ? `?${search.toString()}` : "");

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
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

  const who = [active.name, active.kind, active.code].filter(Boolean).join(" · ");

  return (
    <div className="acting-as-bar" ref={rootRef}>
      <div className="acting-as-bar-inner">
        <p className="acting-as-bar-copy">
          <span className="acting-as-bar-kicker">Acting as</span>
          <span className="acting-as-bar-who" title={who}>
            {active.name}
            <span className="acting-as-bar-meta">
              {" "}
              · {active.kind}
              {active.code ? ` · ${active.code}` : ""}
            </span>
          </span>
        </p>
        {others.length ? (
          <div className="acting-as-bar-switch">
            <button
              type="button"
              className="acting-as-bar-toggle"
              aria-expanded={open}
              aria-controls={menuId}
              onClick={() => setOpen((value) => !value)}
            >
              Switch
            </button>
            {open ? (
              <ul id={menuId} className="acting-as-bar-menu" role="listbox" aria-label="Switch profile">
                {others.map((profile) => (
                  <li key={profile.id} role="option">
                    <form action={setActiveProfile}>
                      <input type="hidden" name="id" value={profile.id} />
                      <input type="hidden" name="next" value={next} />
                      <button type="submit" className="acting-as-bar-option">
                        <strong>{profile.name}</strong>
                        <span>
                          {profile.kind}
                          {profile.code ? ` · ${profile.code}` : ""}
                        </span>
                      </button>
                    </form>
                  </li>
                ))}
                <li>
                  <a className="acting-as-bar-home" href="/?pick=1" onClick={() => setOpen(false)}>
                    Manage on Home
                  </a>
                </li>
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
