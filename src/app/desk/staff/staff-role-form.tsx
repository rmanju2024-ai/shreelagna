"use client";

import { useActionState, type ReactNode } from "react";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";
import type { StaffRoleResult } from "./actions";

export function StaffRoleForm({ action, appoint, children }: {
  action: (state: StaffRoleResult | null, formData: FormData) => Promise<StaffRoleResult>;
  appoint?: boolean;
  children: ReactNode;
}) {
  const [result, submit, pending] = useActionState(action, null);
  return (
    <form action={submit} className={appoint ? "desk-ticket-note-form desk-staff-form" : "desk-staff-form"}>
      {children}
      <button type="submit" className={appoint ? btnPrimary : btnGhost} disabled={pending}>
        {pending ? "Saving…" : appoint ? "Appoint as staff" : "Remove staff"}
      </button>
      {result ? <p className="desk-save-state" role="status">{result.message}</p> : null}
    </form>
  );
}
