"use client";

import { useActionState } from "react";
import { markMarriageFixed, type MarriageResult } from "@/app/app/profiles/mark-marriage";
import { btnPrimary, inputClass } from "@/lib/ui/classes";

const initial: MarriageResult = { ok: false, error: "" };

export function MarriageFixedForm({ profileId, status }: { profileId: string; status: string | null }) {
  const [state, action, pending] = useActionState(markMarriageFixed, initial);
  if (status === "banned") {
    return (
      <section className="settings-marriage">
        <h3>Marriage fixed</h3>
        <p>This profile is closed and cannot be marked as marriage fixed.</p>
      </section>
    );
  }
  if (status === "married" || state.ok) {
    return (
      <section className="settings-marriage">
        <h3>Marriage fixed</h3>
        <p role="status">This profile has left Discover. It stays on your account.</p>
      </section>
    );
  }
  return (
    <section className="settings-marriage">
      <h3>Marriage fixed</h3>
      <p>
        Mark this profile when you are engaged or married. It will leave Discover and stay on your account.
      </p>
      <form action={action} className="settings-marriage-form min-w-0">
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
          <small>Only add their ID if you have an accepted interest and they agree. This will not change their listing; they can mark their own marriage as fixed.</small>
        </label>
        <label>
          A note for us
          <textarea name="note" className={inputClass} rows={3} maxLength={500} placeholder="Optional" />
        </label>
        <button type="submit" className={btnPrimary} disabled={pending}>
          {pending ? "Saving…" : "Mark marriage fixed"}
        </button>
        {state.error ? <p className="browse-flash is-warn" role="alert">{state.error}</p> : null}
      </form>
    </section>
  );
}
