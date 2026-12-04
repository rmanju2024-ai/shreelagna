"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { updateSafetyCase } from "@/app/desk/safety/actions";
import { btnPrimary, cardClass } from "@/lib/ui/classes";
import { SaveSubmit } from "@/components/save-submit";

export type SafetyLine = {
  id: string;
  title: string;
  status: string;
  statusLabel: string;
  statusClass: string;
  when: string;
  assignee: string;
  assignedTo: string | null;
  reporter: { label: string; href: string | null; email: string | null; place: string | null };
  reported: { label: string; href: string | null; place: string | null; previewHref: string | null; editHref: string | null };
  details: string;
  staffNote: string;
  notes: { id: string; body: string; when: string; by: string }[];
  createdAt: string | null;
  dueAt: string | null;
  hidden: boolean;
  blocked: boolean;
  chat: { frozen: boolean; lines: { at: string; who: string; body: string }[] } | null;
};

export function SafetyBoard({
  cases,
  meId,
  staff,
}: {
  cases: SafetyLine[];
  meId: string | null;
  staff: { id: string; label: string }[];
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const item = cases.find((row) => row.id === openId) ?? null;

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!item) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setChatOpen(false);
        setOpenId(null);
      }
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
          <div className="desk-ticket-layer" role="presentation" onClick={() => { setChatOpen(false); setOpenId(null); }}>
            <div
              className="desk-ticket-modal card-3d desk-safety-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="desk-safety-title"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="desk-ticket-modal-head">
                <div>
                  <p className="browse-kicker">Safety report</p>
                  <h2 id="desk-safety-title">{item.title}</h2>
                  <p className="desk-ticket-meta">{item.when}</p>
                </div>
                <div className="help-request-head-actions">
                  <span className={`desk-pill ${item.statusClass}`}>{item.statusLabel}</span>
                  <button type="button" className="help-request-x" aria-label="Close" onClick={() => { setChatOpen(false); setOpenId(null); }}>
                    ×
                  </button>
                </div>
              </header>
              <div className="desk-safety-sheet-body">
                <SlaMark createdAt={item.createdAt} dueAt={item.dueAt} status={item.status} assignedTo={item.assignedTo} />
                <dl className="desk-safety-parties">
                  <div>
                    <dt>Who raised it</dt>
                    <dd>
                      {item.reporter.href ? <Link href={item.reporter.href}>{item.reporter.label}</Link> : item.reporter.label}
                      {item.reporter.email ? <small>{item.reporter.email}</small> : null}
                      {item.reporter.place ? <small>{item.reporter.place}</small> : null}
                    </dd>
                  </div>
                  <div>
                    <dt>Who they flagged</dt>
                    <dd>
                      {item.reported.href ? <Link href={item.reported.href}>{item.reported.label}</Link> : item.reported.label}
                      {item.reported.place ? <small>{item.reported.place}</small> : null}
                      {item.reported.previewHref ? (
                        <span className="desk-safety-links">
                          <Link href={item.reported.previewHref}>Preview</Link>
                          {item.reported.editHref ? <Link href={item.reported.editHref}>Edit in desk</Link> : null}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
                <p className="desk-safety-note">
                  <span>What they wrote</span>
                  {item.details}
                </p>
                <section className="desk-safety-chat">
                  {item.chat ? (
                    chatOpen ? (
                      <>
                        <div className="desk-safety-chat-bar">
                          <h3>Chat {item.chat.frozen ? "(frozen)" : ""}</h3>
                          <button type="button" onClick={() => setChatOpen(false)}>
                            Minimize
                          </button>
                        </div>
                        {item.chat.lines.length ? (
                          <ol>
                            {item.chat.lines.map((line, index) => (
                              <li key={`${line.at}-${index}`}>
                                <time>{line.at}</time>
                                <strong>{line.who}</strong>
                                <p>{line.body}</p>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p>No messages in this chat yet.</p>
                        )}
                      </>
                    ) : (
                      <button type="button" className="desk-safety-chat-link" onClick={() => setChatOpen(true)}>
                        Open chat
                      </button>
                    )
                  ) : (
                    <p>No chat between these two profiles.</p>
                  )}
                </section>
                <form action={updateSafetyCase} className="desk-safety-tools">
                  <input type="hidden" name="id" value={item.id} />
                  <label>
                    Status
                    <select name="status" defaultValue={item.status} aria-label="Case status">
                      <option value="new">New</option>
                      <option value="in_review">In review</option>
                      <option value="resolved">Resolved</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </label>
                  <div className="desk-safety-notes">
                    <p>Staff notes</p>
                    {item.notes.length ? (
                      <ol>
                        {item.notes.map((note) => (
                          <li key={note.id}>
                            <strong>
                              {note.by}
                              {note.when ? <time>{note.when}</time> : null}
                            </strong>
                            <span>{note.body}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="desk-safety-notes-empty">No staff notes yet.</p>
                    )}
                  </div>
                  <label>
                    New note
                    <input name="staff_note" placeholder="Add what you found this visit" />
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="hide_profile" defaultChecked={item.hidden} />
                    <span>
                      Hide reported profile
                      <small>Their profile leaves Discover. People already in their Inbox can still open it. Clear this and save to list them again. A profile the member paused also shows here, and clearing it lists them too.</small>
                    </span>
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="block_both" defaultChecked={item.blocked} />
                    <span>
                      Block both sides
                      <small>Neither family can open the other profile or send a new interest. Clear this and save to lift the block.</small>
                    </span>
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="freeze_chat" defaultChecked={Boolean(item.chat?.frozen)} />
                    <span>
                      Freeze their chat
                      <small>These two can no longer send messages. Earlier messages stay here for staff. Clear this and save to let them write again.</small>
                    </span>
                  </label>
                  <SaveSubmit className={btnPrimary} />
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
          <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line desk-safety-line`}>
            <button type="button" className="desk-ticket-hit" onClick={() => { setChatOpen(false); setOpenId(row.id); }}>
              <span className="desk-ticket-name">{row.title}</span>
              <span className={`desk-pill ${row.statusClass}`}>{row.statusLabel}</span>
              <span className="desk-ticket-meta">
                {row.when}
                {row.hidden ? " · Hidden" : ""}
                {row.blocked ? " · Blocked" : ""}
                {row.chat?.frozen ? " · Chat frozen" : ""}
              </span>
            </button>
            <span className="desk-case-claim">
              {row.assignedTo ? (
                <span className="desk-pill is-hold">{row.assignee}</span>
              ) : (
                <AssignBar kind="safety" id={row.id} assignedTo={null} meId={meId} staff={staff} />
              )}
            </span>
            <button type="button" className="desk-ticket-open" onClick={() => { setChatOpen(false); setOpenId(row.id); }}>
              View
            </button>
          </li>
        ))}
      </ul>
      {dialog}
    </>
  );
}
