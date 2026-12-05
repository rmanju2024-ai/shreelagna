"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readVerificationFiles, reviewVerificationCase } from "@/app/desk/verification/actions";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { isOpenVerification } from "@/lib/verification/member-cases";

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
} as const;

function VerificationDialog({ item, onClose, onSaved }: { item: VerificationLine; onClose: () => void; onSaved: () => void }) {
  const router = useRouter();
  const ref = useTicketDialog(item.id, onClose);
  const [version] = useState(item.version);
  const [files, setFiles] = useState<{ url: string }[] | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<"idle" | "saving" | keyof typeof MESSAGES>("idle");
  const open = isOpenVerification(item.status);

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
            <span className="desk-pill is-hold">{item.assignee}</span>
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
            <ul className="desk-ticket-meta">
              {files.map((file, index) => (
                <li key={file.url}><a href={file.url} target="_blank" rel="noreferrer">Document {index + 1}</a></li>
              ))}
            </ul>
          ) : <p className="desk-ticket-meta">No document uploaded yet.</p>}
          {item.appealNote ? <p className="desk-ticket-meta">Appeal note: {item.appealNote}</p> : null}
          <form
            className="desk-verification-form"
            onSubmit={async (event) => {
              event.preventDefault();
              if (phase === "saving" || phase === "stale") return;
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
              <select name="status" defaultValue={item.status} className={inputClass} disabled={phase === "saving"}>
                <option value="requested">Requested</option>
                <option value="in_review">In review</option>
                <option value="appealed">Appealed</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="withdrawn">Withdrawn</option>
                <option value="expired">Expired</option>
              </select>
            </label>
            <label className="desk-ticket-note-label">
              Note
              <textarea name="note" className={inputClass} rows={3} maxLength={500} defaultValue={item.note} placeholder="Internal reason / decision note" readOnly={phase === "saving"} />
            </label>
            <button type="submit" className={btnPrimary} disabled={phase === "saving" || phase === "stale"}>
              {phase === "saving" ? "Saving…" : "Save decision"}
            </button>
            {phase in MESSAGES ? <p className="desk-save-state" role="status">{MESSAGES[phase as keyof typeof MESSAGES]}</p> : null}
            {phase === "stale" ? <button type="button" className={btnPrimary} onClick={() => { router.refresh(); onClose(); }}>Reload cases</button> : null}
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function VerificationBoard({
  cases,
  meId,
  staff,
}: {
  cases: VerificationLine[];
  meId: string | null;
  staff: { id: string; label: string }[];
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const item = cases.find((row) => row.id === openId) ?? null;

  return (
    <>
      <p className="sr-only" role="status">{notice}</p>
      <ul className="desk-ticket-list">
        {cases.map((row) => (
          <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line`}>
            <button type="button" className="desk-ticket-hit" aria-haspopup="dialog" onClick={() => { setNotice(""); setOpenId(row.id); }}>
              <span className="desk-ticket-name">{row.title}</span>
              <span className={`desk-pill ${row.status === "requested" ? "is-new" : row.status === "approved" ? "is-progress" : row.status === "rejected" || row.status === "withdrawn" || row.status === "expired" ? "is-hold" : "is-progress"}`}>
                {row.statusLabel}
              </span>
              <span className="desk-ticket-meta">{row.when}</span>
            </button>
            <span className="desk-case-claim">
              {row.assignedTo ? (
                <span className="desk-pill is-hold">{row.assignee}</span>
              ) : (
                <AssignBar kind="verification" id={row.id} assignedTo={null} meId={meId} staff={staff} />
              )}
            </span>
            <button type="button" className="desk-ticket-open" aria-haspopup="dialog" onClick={() => { setNotice(""); setOpenId(row.id); }}>
              View
            </button>
          </li>
        ))}
      </ul>
      {item ? <VerificationDialog key={item.id} item={item} onClose={() => setOpenId(null)}
        onSaved={() => { setNotice("Verification decision saved."); setOpenId(null); }} /> : null}
    </>
  );
}
