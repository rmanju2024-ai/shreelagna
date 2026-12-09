"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";
import { btnGhost } from "@/lib/ui/classes";
import { useIsClient } from "@/lib/ui/use-is-client";
import {
  captureDiscoverScroll,
  holdDiscoverScroll,
  lockBodyScroll,
  readDiscoverPath,
  readDiscoverScroll,
  unlockBodyScroll,
} from "@/lib/ui/body-scroll-lock";

export function ProfilePeek({ children }: { children: ReactNode }) {
  const router = useRouter();
  const mounted = useIsClient();
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollY = useRef(0);
  const closing = useRef(false);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const y = scrollY.current || readDiscoverScroll() || 0;
    const fallback = readDiscoverPath() || "/browse";

    // Unlock first so the list is not stuck under position:fixed during back().
    unlockBodyScroll(y);
    // Soft peeks must use history back — replace remounts Discover (refresh loop).
    router.back();
    holdDiscoverScroll(y);

    // Only if back did not leave the peek URL, fall back once — never on a timer race.
    window.setTimeout(() => {
      if (!isBrowseProfilePath(window.location.pathname)) {
        holdDiscoverScroll(y);
        return;
      }
      router.replace(fallback, { scroll: false });
      holdDiscoverScroll(y);
    }, 280);
  };

  useEffect(() => {
    if (!mounted) return;
    closing.current = false;
    const opener = document.activeElement;
    // Prefer the pre-click remembered Y if Next already jumped the window to 0.
    scrollY.current = captureDiscoverScroll(window.scrollY);
    lockBodyScroll(scrollY.current);
    closeRef.current?.focus({ preventScroll: true });

    function onPageHide() {
      unlockBodyScroll(scrollY.current, { restore: false });
    }
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      // close() already unlocked; only clean up if the peek unmounted another way.
      if (!closing.current) unlockBodyScroll(scrollY.current);
      else unlockBodyScroll(scrollY.current, { restore: false });
      if (opener instanceof HTMLElement && opener.isConnected) {
        opener.focus({ preventScroll: true });
      }
      if (closing.current) holdDiscoverScroll(scrollY.current);
    };
  }, [mounted]);

  if (!mounted) return null;

  return createPortal(
    <div className="desk-ticket-layer portrait-peek-layer" role="presentation" onClick={close}>
      <div
        className="desk-ticket-modal card-3d portrait-peek-modal is-member-peek"
        role="dialog"
        aria-modal="true"
        aria-labelledby="portrait-peek-title"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          // A photo, video or verification overlay gets the keyboard first.
          if (document.querySelector(".pv-lightbox, .pv-mobile-pop, dialog[open]")) return;
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          } else if (event.key === "Tab") {
            const items = [...event.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
            )].filter((item) => item.tabIndex >= 0 && item.getClientRects().length > 0);
            const first = items[0];
            const last = items.at(-1);
            if (first && last && document.activeElement === (event.shiftKey ? first : last)) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }
        }}
      >
        <header className="desk-ticket-modal-head portrait-peek-head">
          <h2 id="portrait-peek-title" className="visually-hidden">
            Profile
          </h2>
          <button ref={closeRef} type="button" className={`${btnGhost} desk-ticket-modal-close`} onClick={close}>
            Close
          </button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
