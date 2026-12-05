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
        Mark this profile when you are engaged or married. It will leave Discover and stay on your account.
      </p>
      <form action={action} className="settings-marriage-form">
        <input type="hidden" name="profile_id" value={profileId} />
        <label>
          Where did you meet
          <select name="source" className={inputClass} defaultValue="Marriage Connect">
            <option>Marriage Connect</option>
            <option>Another website</option>
            <option>Local broker</option>
            <option>Relatives</option>
            <option>Friends</option>
            <option>Other</option>
          </select>
        </label>
        <label>
          Other member ID (optional)
          <input name="partner_code" className={inputClass} placeholder="Only if they are on Marriage Connect" autoComplete="off" />
          <small>Adding it also removes their profile from Discover. Only add it if you accepted each other&apos;s interest and they agree.</small>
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
