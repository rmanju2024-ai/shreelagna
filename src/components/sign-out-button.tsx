"use client";

import { useId, useState } from "react";
import { NavGlyph } from "@/components/nav-icons";
import { createClient } from "@/lib/supabase/client";
import { clearQuotaLoginReminder } from "@/components/quota-soft-toast";
import { btnGhost } from "@/lib/ui/classes";

export function SignOutButton({
  className,
  icon = false,
  menuItem = false,
}: {
  className?: string;
  icon?: boolean;
  menuItem?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const errorId = useId();

  async function onClick() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { auth } = createClient();
      const { error } = await auth.signOut();
      if (error) {
        // Supabase can clear the browser session even if revocation fails.
        const session = await auth.getSession();
        if (session.error || session.data.session) throw error;
      }
      try {
        clearQuotaLoginReminder();
      } catch {
        // Session storage is optional and may be blocked by browser settings.
      }
      // Discard the signed-in router cache, including when already on Home.
      location.replace("/");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className || btnGhost} onClick={onClick}
        aria-disabled={busy || undefined} aria-busy={busy || undefined}
        aria-describedby={failed ? errorId : undefined}
        data-keep-menu-open={menuItem || undefined}
        role={menuItem ? "menuitem" : undefined} tabIndex={menuItem ? -1 : undefined}>
        {icon ? (
          <span className="nav-3d-ico">
            <NavGlyph name="out" />
          </span>
        ) : null}
        <span className={icon ? "nav-3d-label" : undefined}>{busy ? "Signing out…" : "Sign out"}</span>
      </button>
      {failed ? (
        <p id={errorId} className="nav-sign-out-error" role="alert">
          Couldn’t sign out. Please try again.
        </p>
      ) : null}
    </>
  );
}
