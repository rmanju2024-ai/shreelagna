"use client";

import { useActionState } from "react";
import { dismissHomeNotice } from "@/app/app/profiles/clear-note";

export type HomeNoticeTarget =
  | { kind: "renewal"; id: string }
  | { kind: "expert"; id: string; note: string };

export function DismissHomeNotice({ target }: { target: HomeNoticeTarget }) {
  const [state, action, pending] = useActionState(dismissHomeNotice, null);
  return (
    <form action={action} className="home-expert-ok">
      <input type="hidden" name="kind" value={target.kind} />
      <input type="hidden" name="id" value={target.id} />
      {target.kind === "expert" ? <input type="hidden" name="note" value={target.note} /> : null}
      <button type="submit" disabled={pending} aria-label={target.kind === "renewal" ? "Dismiss renewal reminder" : "Dismiss expert note"}>
        {pending ? "Saving…" : "Dismiss"}
      </button>
      {state?.error ? <span className="home-notice-status" role="status">{state.error}</span> : null}
    </form>
  );
}
