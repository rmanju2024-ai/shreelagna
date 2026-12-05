"use client";

import { useActionState, type ReactNode } from "react";
import { setProfileStatus } from "./actions";
import { btnPrimary } from "@/lib/ui/classes";

export function ProfileStatusForm({ children }: { children: ReactNode }) {
  const [message, save, pending] = useActionState(setProfileStatus, null);
  return (
    <form action={save} className="desk-status-move">
      {children}
      <button type="submit" className={`${btnPrimary} btn-3d-sm`} disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
      {message ? <p className="desk-save-state" role="status">{message}</p> : null}
    </form>
  );
}
