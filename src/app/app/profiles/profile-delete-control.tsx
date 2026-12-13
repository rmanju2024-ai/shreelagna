"use client";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { deleteOwnProfile } from "@/app/app/profiles/actions";
import { syncBodyScrollLockForResume } from "@/lib/ui/page-resume";
import { deleteDeskProfile } from "@/app/desk/profiles/actions";
import { DELETE_PROFILE_WORD, hasDeleteConfirmation, homeAfterDeleteHref } from "@/lib/profile/delete-confirmation";
import { btnGhost } from "@/lib/ui/classes";

type DeleteResult = { ok: true; switchedTo?: string } | { ok: false; error: string };
const initial: DeleteResult = { ok: false, error: "" };

export function ProfileDeleteControl({
  profileId,
  staff = false,
  compact = false,
}: {
  profileId: string;
  staff?: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const action = (staff ? deleteDeskProfile : deleteOwnProfile) as (
    previousState: DeleteResult,
    formData: FormData,
  ) => Promise<DeleteResult>;
  const [state, formAction, pending] = useActionState(action, initial);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [handoff, setHandoff] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!state.ok) return;
    setOpen(false);
    document.documentElement.style.removeProperty("overflow");
    document.body.style.removeProperty("overflow");
    document.body.style.removeProperty("touch-action");
    syncBodyScrollLockForResume();
    if (staff) {
      router.replace("/desk/profiles");
      router.refresh();
      return;
    }
    const next = state.ok && typeof state.switchedTo === "string" ? state.switchedTo : undefined;
    if (next) setHandoff(next);
    const timer = window.setTimeout(() => {
      router.replace(homeAfterDeleteHref(next));
      router.refresh();
    }, next ? 1400 : 400);
    return () => window.clearTimeout(timer);
  }, [router, staff, state]);

  const close = useCallback(() => {
    if (!pending) {
      setOpen(false);
      setConfirmation("");
      setSubmitted(false);
      trigger.current?.focus();
    }
  }, [pending]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>("input:not([type=hidden]):not(:disabled), button:not(:disabled)");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (!dialogRef.current.contains(document.activeElement) ||
        (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  const dialog = open ? (
    <div className="profile-delete-layer" role="presentation" onMouseDown={close}>
      <div
        ref={dialogRef}
        className="profile-delete-dialog card-3d max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="profile-delete-dialog-icon" aria-hidden>!</span>
        <p className="browse-kicker">Permanent action</p>
        <h2 id={titleId}>Delete this profile?</h2>
        <p id={descriptionId}>
          This permanently removes the profile, photos, introductions, and chats. Other members may still see a closed entry for past interests. This cannot be undone.
        </p>
        <form action={formAction} onSubmit={() => setSubmitted(true)} className="profile-delete-dialog-form">
          <input type="hidden" name="profile_id" value={profileId} />
          <label>
            Type <b>{DELETE_PROFILE_WORD}</b> to continue
            <input
              name="confirmation"
              value={confirmation}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          {submitted && !pending && !state.ok && state.error ? <p className="profile-delete-error" role="alert">{state.error}</p> : null}
          <div className="profile-delete-dialog-actions">
            <button type="button" className={btnGhost} disabled={pending} onClick={close} autoFocus>
              Keep profile
            </button>
            <button
              className={`${btnGhost} profile-delete-confirm`}
              type="submit"
              disabled={pending || !hasDeleteConfirmation(confirmation)}
            >
              {pending ? "Deleting…" : "Delete permanently"}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className={`profile-delete-control${compact ? " is-compact" : ""}`}>
      {!compact ? <p>Remove this matrimonial profile permanently. This cannot be undone.</p> : null}
      <button
        ref={trigger}
        className={btnGhost}
        type="button"
        onClick={() => setOpen(true)}
      >
        Delete profile
      </button>
      </div>
      {dialog ? createPortal(dialog, document.body) : null}
      {handoff
        ? createPortal(
            <div className="profile-delete-layer" role="status" aria-live="polite">
              <div className="profile-delete-dialog card-3d">
                <p className="browse-kicker">Profile is deleted</p>
                <h2>Switching to {handoff}</h2>
                <p>This profile is now in use. Opening Home…</p>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
