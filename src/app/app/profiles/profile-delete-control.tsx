"use client";

import { useActionState, useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteDeskProfile } from "@/app/desk/profiles/actions";
import { DELETE_PROFILE_WORD, hasDeleteConfirmation } from "@/lib/profile/delete-confirmation";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";

type DeskDeleteResult = { ok: true } | { ok: false; error: string };
const deskInitial: DeskDeleteResult = { ok: false, error: "" };

function DeleteSubmitButton({ ready, busy }: { ready: boolean; busy: boolean }) {
  return (
    <button
      className={`${btnPrimary} profile-delete-confirm`}
      type="submit"
      disabled={!ready}
      aria-busy={busy || undefined}
    >
      {busy ? "Deleting…" : "Delete permanently"}
    </button>
  );
}

export function ProfileDeleteControl({
  profileId,
  staff = false,
  compact = false,
  returnTo = "/app/settings/closing",
}: {
  profileId: string;
  staff?: boolean;
  compact?: boolean;
  returnTo?: string;
}) {
  const [deskState, deskAction, deskPending] = useActionState(
    deleteDeskProfile as (previousState: DeskDeleteResult, formData: FormData) => Promise<DeskDeleteResult>,
    deskInitial,
  );
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const started = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const busy = submitted || deskPending;
  const ready = hasDeleteConfirmation(confirmation);

  const close = useCallback(() => {
    if (busy) return;
    started.current = false;
    setOpen(false);
    setConfirmation("");
    setSubmitted(false);
    trigger.current?.focus();
  }, [busy]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") close();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        "input:not([type=hidden]):not(:disabled), button:not(:disabled)",
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (
        !dialogRef.current.contains(document.activeElement) ||
        (event.shiftKey ? document.activeElement === first : document.activeElement === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [close, open]);

  useEffect(() => {
    if (!staff || !deskState.ok) return;
    window.location.replace("/desk/profiles");
  }, [staff, deskState.ok]);

  useEffect(() => {
    if (!staff || deskPending || !submitted) return;
    if (!deskState.ok && deskState.error) {
      started.current = false;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
      setSubmitted(false);
    }
  }, [staff, deskPending, submitted, deskState]);

  const error = staff && !deskPending && !deskState.ok ? deskState.error : "";

  const dialog = open ? (
    <div className="profile-delete-layer" role="presentation" onMouseDown={close}>
      <div
        ref={dialogRef}
        className={`profile-delete-dialog card-3d max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain${busy ? " is-busy" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy || undefined}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="profile-delete-dialog-icon" aria-hidden>
          !
        </span>
        <p className="browse-kicker">Permanent action</p>
        <h2 id={titleId}>Delete this profile?</h2>
        <p id={descriptionId}>
          This permanently removes the profile, photos, introductions, and chats. Other members may still see a closed
          entry for past interests. This cannot be undone.
        </p>
        <form
          className="profile-delete-dialog-form"
          method={staff ? undefined : "post"}
          action={staff ? deskAction : "/app/profiles/delete"}
          onSubmit={(event) => {
            if (started.current) {
              event.preventDefault();
              return;
            }
            started.current = true;
            setSubmitted(true);
          }}
        >
          <input type="hidden" name="profile_id" value={profileId} />
          {staff ? null : <input type="hidden" name="from" value={returnTo} />}
          <input type="hidden" name="confirmation" value={confirmation} />
          <label>
            Type <b>{DELETE_PROFILE_WORD}</b> to continue
            <input
              value={confirmation}
              autoComplete="off"
              spellCheck={false}
              readOnly={busy}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </label>
          {error ? (
            <p className="profile-delete-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="profile-delete-dialog-actions">
            <button type="button" className={btnGhost} disabled={busy} onClick={close} autoFocus>
              Keep profile
            </button>
            <DeleteSubmitButton ready={ready} busy={busy} />
          </div>
        </form>
        {busy ? (
          <div className="profile-delete-busy" role="status" aria-live="assertive">
            <span className="profile-delete-busy-spin" aria-hidden />
            <strong>Deleting this profile…</strong>
            <p>One tap is enough. Please keep this page open.</p>
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  return (
    <>
      <div className={`profile-delete-control${compact ? " is-compact" : ""}`}>
        {!compact ? <p>Remove this matrimonial profile permanently. This cannot be undone.</p> : null}
        <button ref={trigger} className={`${btnPrimary} profile-delete-go`} type="button" onClick={() => setOpen(true)}>
          Delete profile
        </button>
      </div>
      {dialog ? createPortal(dialog, document.body) : null}
    </>
  );
}
