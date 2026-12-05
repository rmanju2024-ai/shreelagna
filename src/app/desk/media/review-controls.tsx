"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { reviewMediaItem } from "@/app/desk/media/actions";
import { MEDIA_REJECT_REASONS } from "@/lib/desk/media-review";
import { btnGhost, btnPrimary, inputClass } from "@/lib/ui/classes";

const ReviewContext = createContext<{ action: (formData: FormData) => void; pending: boolean } | null>(null);

export function MediaReviewControls({ children }: { children: ReactNode }) {
  const [state, action, pending] = useActionState(reviewMediaItem, null);
  return (
    <ReviewContext.Provider value={{ action, pending }}>
      {/* Keep the result visible even when the reviewed card leaves the queue. */}
      <div role="status" aria-live="polite">
        {pending || state ? (
          <p className="desk-profile-nudge">{pending ? "Saving media review…" : state?.message}</p>
        ) : null}
      </div>
      {children}
    </ReviewContext.Provider>
  );
}

export function MediaReviewForm({ id, kind }: { id: string; kind: string }) {
  const controls = useContext(ReviewContext);
  const [reason, setReason] = useState<string>(MEDIA_REJECT_REASONS[0].id);
  if (!controls) return null;
  const { action, pending } = controls;
  return (
    <form action={action} className="desk-media-tools" aria-busy={pending}>
      <input type="hidden" name="id" value={id} />
      <label className="desk-ticket-note-label">
        If rejecting
        <select name="reason" className={inputClass} value={reason} onChange={(event) => setReason(event.target.value)} disabled={pending}>
          {MEDIA_REJECT_REASONS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <span className="desk-media-actions">
        <button type="submit" name="decision" value="approved" className={btnPrimary} disabled={pending}>
          Approve
        </button>
        <button type="submit" name="decision" value="rejected" className={btnGhost} disabled={pending}>
          Reject
        </button>
      </span>
      {kind !== "photo" ? (
        <button type="submit" name="decision" value="pending" className={`${btnGhost} desk-media-hold`} disabled={pending}>
          Keep on hold
        </button>
      ) : null}
    </form>
  );
}
