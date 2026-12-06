"use client";

import { useActionState, type ReactNode } from "react";
import { setProfileStatus } from "./actions";
import { btnPrimary } from "@/lib/ui/classes";

export function ProfileStatusForm({
  children,
  locked = false,
  hint = null,
}: {
  children: ReactNode;
  locked?: boolean;
  hint?: string | null;
}) {
  const [message, save, pending] = useActionState(setProfileStatus, null);
  return (
    <form action={save} className="desk-status-move">
      <fieldset disabled={locked || pending} className="desk-status-move-fields">
        {children}
        <button type="submit" className={`${btnPrimary} btn-3d-sm`} disabled={locked || pending}>
          {pending ? "Saving…" : "Save"}
        </button>
      </fieldset>
      {hint ? <p className="desk-save-state" role="status">{hint}</p> : null}
      {message ? <p className="desk-save-state" role="status">{message}</p> : null}
    </form>
  );
}
