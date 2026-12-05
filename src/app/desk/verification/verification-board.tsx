"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { reviewVerificationCase } from "@/app/desk/verification/actions";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import { SaveSubmit } from "@/components/save-submit";

export type VerificationLine = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  when: string;
  assignee: string;
  assignedTo: string | null;
  createdAt: string | null;
  dueAt: string | null;
  note: string;
  appealNote: string;
  profileHref: string;
  files: { name: string; url: string }[];
};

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
  const [mounted, setMounted] = useState(false);
  const item = cases.find((row) => row.id === openId) ?? null;

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!item) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [item]);

  const dialog =
    item && mounted
      ? createPortal(
          <div className="desk-ticket-layer" role="presentation" onClick={() => setOpenId(null)}>
            <div
              className="desk-ticket-modal card-3d"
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
                <button type="button" className="desk-ticket-close" onClick={() => setOpenId(null)}>
                  Close
                </button>
              </header>
              <div className="desk-ticket-modal-body">
                <p className="desk-ticket-meta">
                  <Link href={item.profileHref}>Preview profile</Link>
                  {" · "}
                  <span className="desk-pill is-hold">{item.assignee}</span>
                </p>
                <SlaMark createdAt={item.createdAt} dueAt={item.dueAt} status={item.status} assignedTo={item.assignedTo} />
                {item.files.length ? (
                  <ul className="desk-ticket-meta">
                    {item.files.map((file, index) => (
                      <li key={file.url}>
                        <a href={file.url} target="_blank" rel="noreferrer">
                          Document {index + 1}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="desk-ticket-meta">No document uploaded yet</p>
                )}
                {item.appealNote ? <p className="desk-ticket-meta">Appeal note: {item.appealNote}</p> : null}
                <form action={reviewVerificationCase} className="desk-profile-actions">
                  <input type="hidden" name="id" value={item.id} />
                  <label className="desk-ticket-note-label">
                    Status
                    <select name="status" defaultValue={item.status || "in_review"} className={inputClass} aria-label="Status">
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
                    <textarea name="note" className={inputClass} rows={3} maxLength={500} defaultValue={item.note} placeholder="Internal reason / decision note" />
                  </label>
                  <SaveSubmit label="Save decision" className={btnPrimary} />
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <ul className="desk-ticket-list">
        {cases.map((row) => (
          <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line`}>
            <button type="button" className="desk-ticket-hit" onClick={() => setOpenId(row.id)}>
              <span className="desk-ticket-name">{row.title}</span>
              <span className={`desk-pill ${row.status === "requested" ? "is-new" : row.status === "approved" ? "is-progress" : row.status === "rejected" || row.status === "withdrawn" || row.status === "expired" ? "is-hold" : "is-progress"}`}>
                {row.statusLabel}
              </span>
              <span className="desk-ticket-meta">
                {row.when}
                {row.files.length ? ` · ${row.files.length} document${row.files.length === 1 ? "" : "s"}` : " · No document yet"}
              </span>
            </button>
            <span className="desk-case-claim">
              {row.assignedTo ? (
                <span className="desk-pill is-hold">{row.assignee}</span>
              ) : (
                <AssignBar kind="verification" id={row.id} assignedTo={null} meId={meId} staff={staff} />
              )}
            </span>
            <button type="button" className="desk-ticket-open" onClick={() => setOpenId(row.id)}>
              View
            </button>
          </li>
        ))}
      </ul>
      {dialog}
    </>
  );
}
