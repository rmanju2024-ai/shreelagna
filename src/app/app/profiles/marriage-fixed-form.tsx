"use client";

import { useActionState } from "react";
import { markMarriageFixed, type MarriageResult } from "@/app/app/profiles/mark-marriage";
import { btnPrimary, inputClass } from "@/lib/ui/classes";

const initial: MarriageResult = { ok: false, error: "" };

export function MarriageFixedForm({ profileId, already }: { profileId: string; already: boolean }) {
  const [state, action, pending] = useActionState(markMarriageFixed, initial);
  if (already || state.ok) {
    return (
      <section className="settings-marriage">
        <h3>Marriage fixed</h3>
        <p>This profile has left Discover. We are keeping it so we can greet you.</p>
      </section>
    );
  }
  return (
    <section className="settings-marriage">
      <h3>Marriage fixed</h3>
      <p>
        When you are engaged or married, mark this profile. It leaves Discover. If you have both accepted, add the other member ID and that profile leaves Discover too. A short note is welcome. We keep the profiles so we can greet you. Delete stays separate, for when you want a profile removed.
      </p>
      <form action={action} className="settings-marriage-form">
        <input type="hidden" name="profile_id" value={profileId} />
        <label>
          Other member ID
          <input name="partner_code" className={inputClass} placeholder="Optional" autoComplete="off" />
        </label>
        <label>
          A note for us
          <textarea name="note" className={inputClass} rows={3} maxLength={500} placeholder="Optional" />
        </label>
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : "Mark marriage fixed"}
        </button>
        {state.error ? <p className="browse-flash is-warn">{state.error}</p> : null}
      </form>
    </section>
  );
}
