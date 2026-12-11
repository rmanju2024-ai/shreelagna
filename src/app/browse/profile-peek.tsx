"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { isBrowseProfilePath } from "@/lib/nav/scroll-policy";
import { btnGhost } from "@/lib/ui/classes";
import { isAuthDeadEndPath } from "@/lib/ui/dismiss";
import { useIsClient } from "@/lib/ui/use-is-client";
import {
  freezeDiscoverPort,
  readDiscoverPortPath,
  readDiscoverPortY,
  unfreezeDiscoverPort,
} from "@/lib/ui/discover-scrollport";

function lockDocumentScroll() {
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
}

function unlockDocumentScroll() {
  document.documentElement.style.removeProperty("overflow");
  document.body.style.removeProperty("overflow");
}

export function ProfilePeek({ children }: { children: ReactNode }) {
  const router = useRouter();
  const mounted = useIsClient();
  const closeRef = useRef<HTMLButtonElement>(null);
  const portY = useRef(0);
  const closing = useRef(false);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const y = portY.current || readDiscoverPortY();
    const fallback = readDiscoverPortPath();

    // Restore list place first. Never focus the card — that scrolls to the opened profile.
    unfreezeDiscoverPort(y);
    unlockDocumentScroll();
    router.back();

    window.setTimeout(() => {
      unfreezeDiscoverPort(y);
      const now = `${window.location.pathname}${window.location.search}`;
      // Still on the profile, or bounced onto /login from OAuth history — leave safely.
      if (isBrowseProfilePath(window.location.pathname) || isAuthDeadEndPath(now)) {
        router.replace(fallback || "/browse", { scroll: false });
        unfreezeDiscoverPort(y);
      }
    }, 260);
  };

  useEffect(() => {
    if (!mounted) return;
    closing.current = false;
    portY.current = freezeDiscoverPort();
    lockDocumentScroll();
    closeRef.current?.focus({ preventScroll: true });

    function onPageHide() {
      unlockDocumentScroll();
    }
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      unlockDocumentScroll();
      unfreezeDiscoverPort(portY.current);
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
