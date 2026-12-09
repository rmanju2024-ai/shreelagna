"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readVerificationFiles, reviewVerificationCase } from "@/app/desk/verification/actions";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { canEditDeskWork, deskClaimHint } from "@/lib/desk/claim";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { DESK_VERIFY_DECISIONS } from "@/lib/verification/desk-status";
import { isOpenVerification } from "@/lib/verification/member-cases";

function evidencePreviewKind(url: string): "image" | "pdf" | "other" {
  const path = url.split("?")[0]?.toLowerCase() ?? "";
  if (/\.(pdf)$/.test(path)) return "pdf";
  if (/\.(jpe?g|png|gif|webp|heic|heif)$/.test(path)) return "image";
  return "other";
}

export type VerificationLine = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  when: string;
  assignee: string;
  assignedTo: string | null;
  version: string;
  createdAt: string | null;
  dueAt: string | null;
  note: string;
  appealNote: string;
  profileHref: string;
};

const MESSAGES = {
  failed: "Could not save this decision. Try again.",
  note: "Enter the reason before rejecting this request.",
  stale: "This case changed after you opened it. Reload cases and review the latest details before trying again.",
  busy: "Another review is already open for this profile. Close it before reopening this case.",
  unassigned: "Take this case before changing status or adding notes.",
  held: "Only the assigned staff member can change status or add notes.",
} as const;

function VerificationDialog({
  item,
  meId,
  staff,
  admin,
  onClose,
  onSaved,
  onTaken,
}: {
  item: VerificationLine;
  meId: string | null;
  staff: { id: string; label: string }[];
  admin: boolean;
  onClose: () => void;
  onSaved: () => void;
  onTaken: (assigneeId?: string, label?: string) => void;
}) {
  const router = useRouter();
  const ref = useTicketDialog(item.id, onClose);
  const [version] = useState(item.version);
  const [files, setFiles] = useState<{ url: string }[] | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null);
  const [phase, setPhase] = useState<"idle" | "saving" | keyof typeof MESSAGES>("idle");
  const baselineStatus = DESK_VERIFY_DECISIONS.some((option) => option.id === item.status) ? item.status : "in_review";
  const baselineNote = item.note ?? "";
  const [statusValue, setStatusValue] = useState(baselineStatus);
  const [noteValue, setNoteValue] = useState(baselineNote);
  const open = isOpenVerification(item.status);
  const editable = canEditDeskWork(item.assignedTo, meId);
  const claimHint = deskClaimHint(item.assignedTo, meId);
  const locked = !editable || !open || phase === "saving" || phase === "stale";
  const dirty = statusValue !== baselineStatus || noteValue.trim() !== baselineNote.trim();
  const canSave = editable && open && dirty && phase !== "saving" && phase !== "stale";
  const previewKind = preview ? evidencePreviewKind(preview.url) : null;

  useEffect(() => {
    if (!open) return;
    let active = true;
    void readVerificationFiles(item.id).then((result) => {
      if (active) setFiles(result);
    }).catch(() => {
      if (active) setFiles(null);
    });
    return () => { active = false; };
  }, [open, item.id, item.version, attempt]);

  useEffect(() => {
    if (!preview) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPreview(null);
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [preview]);

  return createPortal(
    <div className="desk-ticket-layer desk-review-layer" role="presentation" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        className="desk-ticket-modal desk-verification-modal card-3d"
        role="dialog"
        aria-modal="true"
        aria-labelledby="desk-verify-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="desk-ticket-modal-head">
          <div>
            <p className="browse-kicker">Identity check</p>
            <h2 id="desk-verify-title">{item.title}</h2>
            <p className="desk-ticket-meta">{item.when}</p>
          </div>
          <button type="button" className="help-request-x" aria-label="Close" data-dialog-close onClick={onClose}>×</button>
        </header>
        <div className="desk-ticket-modal-body">
          <p className="desk-ticket-meta">
            <Link href={item.profileHref} prefetch={false}>Preview profile</Link>
            {" · "}
            <span className="desk-case-handle">
              {admin ? null : <span className="desk-pill is-hold">{item.assignee}</span>}
              {admin || !item.assignedTo ? (
                <AssignBar
                  kind="verification"
                  id={item.id}
                  assignedTo={item.assignedTo}
                  meId={meId}
                  status={item.status}
                  staff={staff}
                  admin={admin}
                  onTaken={onTaken}
                />
              ) : null}
            </span>
          </p>
          <SlaMark createdAt={item.createdAt} dueAt={item.dueAt} status={item.status} assignedTo={item.assignedTo} />
          {!open ? <p className="desk-ticket-meta">Documents are unavailable after a review closes.</p> : files === undefined ? (
            <p className="desk-ticket-meta" role="status">Loading documents…</p>
          ) : !files ? (
            <div className="desk-ticket-meta">
              <p role="status">Could not load documents.</p>
              <button type="button" className={btnPrimary} onClick={() => { setFiles(undefined); setAttempt((n) => n + 1); }}>Retry documents</button>
            </div>
          ) : files.length ? (
            <ul className="desk-verify-docs">
              {files.map((file, index) => {
                const label = `Document ${index + 1}`;
                return (
                  <li key={file.url}>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => setPreview({ url: file.url, label })}
                    >
                      Open {label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="desk-ticket-meta">No document uploaded yet.</p>}
          {item.appealNote ? <p className="desk-ticket-meta">Appeal note: {item.appealNote}</p> : null}
          <form
            className="desk-verification-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (phase === "saving" || phase === "stale" || !editable || !open || !dirty) return;
              const data = new FormData(event.currentTarget);
              setPhase("saving");
              try {
                const result = await reviewVerificationCase(data);
                if (result === "saved") onSaved();
                else setPhase(result);
              } catch {
                setPhase("failed");
              }
            }}
          >
            <input type="hidden" name="id" value={item.id} />
            <input type="hidden" name="version" value={version} />
            <label className="desk-ticket-note-label">
              Status
              <select
                name="status"
                value={statusValue}
                className={inputClass}
                disabled={locked}
                aria-label="Status"
                onChange={(event) => setStatusValue(event.target.value)}
              >
                {DESK_VERIFY_DECISIONS.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="desk-ticket-note-label">
              Note
              <textarea
                name="note"
                className={inputClass}
                rows={3}
                maxLength={500}
                value={noteValue}
                placeholder="Internal reason / decision note"
                readOnly={locked}
                aria-label="Note"
                onChange={(event) => setNoteValue(event.target.value)}
              />
            </label>
            <button type="submit" className={btnPrimary} disabled={!canSave}>
              {phase === "saving" ? "Saving…" : "Save decision"}
            </button>
            {claimHint && open ? <p className="desk-save-state" role="status">{claimHint}</p> : null}
            {phase in MESSAGES ? <p className="desk-save-state" role="status">{MESSAGES[phase as keyof typeof MESSAGES]}</p> : null}
            {phase === "stale" ? <button type="button" className={btnPrimary} onClick={() => { router.refresh(); onClose(); }}>Reload cases</button> : null}
          </form>
        </div>
        {preview ? (
          <div
            className="desk-verify-preview"
            role="dialog"
            aria-modal="true"
            aria-label={`${preview.label} preview`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="desk-verify-preview-head">
              <p>{preview.label}</p>
              <button
                type="button"
                className={btnPrimary}
                onClick={() => setPreview(null)}
              >
                Back to decision
              </button>
            </header>
            <div className="desk-verify-preview-body">
              {previewKind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={preview.label} className="desk-verify-preview-media" />
              ) : previewKind === "pdf" ? (
                <iframe title={preview.label} src={preview.url} className="desk-verify-preview-frame" />
              ) : (
                <p className="desk-ticket-meta">
                  This file type needs a separate tab.{" "}
                  <a href={preview.url} target="_blank" rel="noreferrer">Open file</a>
                  , then return here for the verdict.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export function VerificationBoard({
  cases,
  meId,
  staff,
  admin = false,
}: {
  cases: VerificationLine[];
  meId: string | null;
  staff: { id: string; label: string }[];
  admin?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [handlers, setHandlers] = useState<Record<string, { id: string; label: string }>>({});
  const meLabel = staff.find((person) => person.id === meId)?.label || "You";
  function rememberHandler(rowId: string, assigneeId?: string, label?: string) {
    if (!assigneeId) return;
    setHandlers((current) => ({
      ...current,
      [rowId]: { id: assigneeId, label: label || staff.find((person) => person.id === assigneeId)?.label || meLabel },
    }));
  }
  const item = cases.find((row) => row.id === openId) ?? null;
  const openItem = item
    ? {
        ...item,
        assignedTo: item.assignedTo ?? handlers[item.id]?.id ?? null,
        assignee: item.assignedTo ? item.assignee : handlers[item.id]?.label || "Unassigned",
      }
    : null;

  return (
    <>
      <p className="sr-only" role="status">{notice}</p>
      <ul className="desk-ticket-list">
        {cases.map((row) => {
          const assignedTo = row.assignedTo ?? handlers[row.id]?.id ?? null;
          const assignee = row.assignedTo ? row.assignee : handlers[row.id]?.label || "Unassigned";
          return (
            <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line`}>
              <button type="button" className="desk-ticket-hit" aria-haspopup="dialog" onClick={() => { setNotice(""); setOpenId(row.id); }}>
                <span className="desk-ticket-name">{row.title}</span>
                <span className={`desk-pill ${row.status === "requested" ? "is-new" : row.status === "approved" ? "is-progress" : row.status === "rejected" || row.status === "withdrawn" || row.status === "expired" ? "is-hold" : "is-progress"}`}>
                  {row.statusLabel}
                </span>
                <span className="desk-ticket-meta">{row.when}</span>
              </button>
              <span className="desk-case-claim">
                {admin || !assignedTo ? (
                  <AssignBar
                    kind="verification"
                    id={row.id}
                    assignedTo={assignedTo}
                    meId={meId}
                    status={row.status}
                    staff={staff}
                    admin={admin}
                    onTaken={(assigneeId, label) => rememberHandler(row.id, assigneeId, label)}
                  />
                ) : (
                  <span className="desk-pill is-hold">{assignee}</span>
                )}
              </span>
              <button type="button" className="desk-ticket-open" aria-haspopup="dialog" onClick={() => { setNotice(""); setOpenId(row.id); }}>
                View
              </button>
            </li>
          );
        })}
      </ul>
      {openItem ? (
        <VerificationDialog
          key={`${openItem.id}-${openItem.assignedTo ?? "none"}`}
          item={openItem}
          meId={meId}
          staff={staff}
          admin={admin}
          onClose={() => setOpenId(null)}
          onSaved={() => { setNotice("Verification decision saved."); setOpenId(null); }}
          onTaken={(assigneeId, label) => rememberHandler(openItem.id, assigneeId, label)}
        />
      ) : null}
    </>
  );
}
