"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AssignBar, SlaMark } from "@/app/desk/queue-tools";
import { updateSafetyCase } from "@/app/desk/safety/actions";
import { canEditDeskWork, deskClaimHint } from "@/lib/desk/claim";
import type { SafetyChatResult, SafetySaveStep } from "@/lib/desk/safety-actions";
import { safetyStatusLabel } from "@/lib/desk/safety-cases";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { btnPrimary, cardClass } from "@/lib/ui/classes";

export type SafetyLine = {
  id: string;
  title: string;
  sourceStatus: string | null;
  status: string;
  statusLabel: string;
  statusClass: string;
  when: string;
  assignee: string;
  assignedTo: string | null;
  reporter: { label: string; href: string | null; email: string | null; place: string | null };
  reported: { label: string; href: string | null; place: string | null; editHref: string | null };
  details: string;
  notes: { id: string; body: string; when: string; by: string }[];
  createdAt: string | null;
  dueAt: string | null;
  hidden: boolean;
  blocked: boolean;
};

const SAVE_LABELS: Record<SafetySaveStep, string> = {
  note: "staff note history",
  hide: "profile visibility",
  block: "profile block",
  freeze: "chat freeze",
};

function SafetyDialog({
  item,
  meId,
  staff,
  admin,
  onClose,
  onSaved,
  onTaken,
}: {
  item: SafetyLine;
  meId: string | null;
  staff: { id: string; label: string }[];
  admin: boolean;
  onClose: () => void;
  onSaved: () => void;
  onTaken: (assigneeId?: string, label?: string) => void;
}) {
  const router = useRouter();
  const [chatOpen, setChatOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; result: SafetyChatResult }>();
  const [expectedStatus, setExpectedStatus] = useState(item.sourceStatus);
  const [baseHidden, setBaseHidden] = useState(item.hidden);
  const [baseBlocked, setBaseBlocked] = useState(item.blocked);
  const [hidden, setHidden] = useState(item.hidden);
  const [blocked, setBlocked] = useState(item.blocked);
  const [freezeDraft, setFreezeDraft] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [message, setMessage] = useState("");
  const dialogRef = useTicketDialog(item.id, () => { if (!saving) onClose(); });
  const result = loaded?.attempt === attempt ? loaded.result : undefined;
  const chat = result?.kind === "ready" ? result.chat : null;
  const frozen = result?.kind === "ready" ? result.chat?.frozen ?? false : result?.frozen ?? null;
  const [statusValue, setStatusValue] = useState(item.status);
  const editable = canEditDeskWork(item.assignedTo, meId);
  const claimHint = deskClaimHint(item.assignedTo, meId);
  const locked = !editable || saving || stale;
  const freezeChanged = frozen !== null && freezeDraft !== null && freezeDraft !== frozen;
  const dirty =
    statusValue !== item.status ||
    Boolean(note.trim()) ||
    hidden !== baseHidden ||
    blocked !== baseBlocked ||
    freezeChanged;
  const canSave = editable && dirty && !saving && !stale;

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/desk/safety/chat?report=${encodeURIComponent(item.id)}`, {
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    }).then(async (response) => {
      const answer = await response.json() as SafetyChatResult;
      if (!controller.signal.aborted) setLoaded({ attempt, result: answer });
    }).catch(() => {
      if (!controller.signal.aborted) setLoaded({ attempt, result: { kind: "error", frozen: null } });
    });
    return () => controller.abort();
  }, [attempt, item.id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || stale || !editable || !dirty) return;
    const data = new FormData(event.currentTarget);
    const status = String(data.get("status"));
    data.set("expected_status", expectedStatus ?? "");
    if (hidden === baseHidden) data.delete("hide_profile");
    else data.set("hide_profile", hidden ? "on" : "off");
    if (blocked === baseBlocked) data.delete("block_both");
    else data.set("block_both", blocked ? "on" : "off");
    if (freezeChanged) {
      data.set("freeze_chat", freezeDraft ? "on" : "off");
    }

    setSaving(true);
    setMessage("");
    try {
      const saved = await updateSafetyCase(data);
      if (saved.kind === "saved") {
        onSaved();
      } else if (saved.kind === "partial") {
        setExpectedStatus(status);
        if (!saved.failed.includes("note")) setNote("");
        if (!saved.failed.includes("hide")) setBaseHidden(hidden);
        if (!saved.failed.includes("block")) setBaseBlocked(blocked);
        if (data.has("freeze_chat") && !saved.failed.includes("freeze")) {
          setFreezeDraft(null);
          setAttempt((n) => n + 1);
        }
        setMessage(`The report status was saved, but these changes failed: ${saved.failed.map((step) => SAVE_LABELS[step]).join(", ")}. Try saving again.`);
      } else if (saved.kind === "stale") {
        setStale(true);
        setMessage("This report changed or was removed. Reload reports before saving.");
      } else if (saved.kind === "unassigned") {
        setMessage("Take this report before changing status or adding notes.");
      } else if (saved.kind === "held") {
        setMessage("Only the assigned staff member can change status or add notes.");
      } else {
        setMessage("Could not save this report. Please try again.");
      }
    } catch {
      setStale(true);
      setMessage("Could not confirm the save. Reload reports and check what was saved before trying again.");
    } finally {
      setSaving(false);
    }
  }

  const persistedStatus = expectedStatus ?? "new";
  return createPortal(
          <div className="desk-ticket-layer" role="presentation" onClick={() => { if (!saving) onClose(); }}>
            <div
              ref={dialogRef}
              tabIndex={-1}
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
                  <span className={`desk-pill ${persistedStatus === "new" ? "is-new" : persistedStatus === "in_review" ? "is-busy" : "is-done"}`}>{safetyStatusLabel(persistedStatus)}</span>
                  <button type="button" className="help-request-x" aria-label="Close" data-dialog-close disabled={saving} onClick={onClose}>
                    ×
                  </button>
                </div>
              </header>
              <div className="desk-safety-sheet-body">
                <SlaMark createdAt={item.createdAt} dueAt={item.dueAt} status={persistedStatus} assignedTo={item.assignedTo} />
                <p className="desk-ticket-meta desk-case-handle">
                  {admin ? null : <span className="desk-pill is-hold">{item.assignee}</span>}
                  {admin || !item.assignedTo ? (
                    <AssignBar
                      kind="safety"
                      id={item.id}
                      assignedTo={item.assignedTo}
                      meId={meId}
                      status={persistedStatus}
                      staff={staff}
                      admin={admin}
                      onTaken={onTaken}
                    />
                  ) : null}
                </p>
                <dl className="desk-safety-parties">
                  <div>
                    <dt>Who raised it</dt>
                    <dd>
                      {item.reporter.href ? <Link href={item.reporter.href} prefetch={false}>{item.reporter.label}</Link> : item.reporter.label}
                      {item.reporter.email ? <small>{item.reporter.email}</small> : null}
                      {item.reporter.place ? <small>{item.reporter.place}</small> : null}
                    </dd>
                  </div>
                  <div>
                    <dt>Who they flagged</dt>
                    <dd>
                      {item.reported.href ? <Link href={item.reported.href} prefetch={false}>{item.reported.label}</Link> : item.reported.label}
                      {item.reported.place ? <small>{item.reported.place}</small> : null}
                      {item.reported.href ? (
                        <span className="desk-safety-links">
                          <Link href={item.reported.href} prefetch={false}>Preview</Link>
                          {item.reported.editHref ? <Link href={item.reported.editHref} prefetch={false}>Edit in desk</Link> : null}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
                <p className="desk-safety-note">
                  <span>What they wrote</span>
                  {item.details}
                </p>
                <section className="desk-safety-chat" aria-label="Reported chat" aria-busy={!result}>
                  {!result ? <p role="status">Loading chat…</p> : result.kind === "error" ? (
                    <>
                      <p role="alert">Could not load chat.</p>
                      <button type="button" className="desk-safety-chat-link" onClick={() => setAttempt((n) => n + 1)}>Retry chat</button>
                    </>
                  ) : chat ? (
                    <>
                      <div className="desk-safety-chat-bar">
                        {chatOpen ? <h3>Chat {chat.frozen ? "(frozen)" : ""}</h3> : null}
                        <button type="button" className="desk-safety-chat-link" aria-expanded={chatOpen} aria-controls="desk-safety-messages" onClick={() => setChatOpen(!chatOpen)}>
                          {chatOpen ? "Minimize" : chat.frozen ? "Open chat (frozen)" : "Open chat"}
                        </button>
                      </div>
                      <div id="desk-safety-messages" hidden={!chatOpen}>
                        {chat.lines.length ? (
                          <ol>
                            {chat.lines.map((line, index) => (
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
                      </div>
                    </>
                  ) : (
                    <p>No chat between these two profiles.</p>
                  )}
                </section>
                <form onSubmit={save} className="desk-safety-tools" aria-busy={saving}>
                  <input type="hidden" name="id" value={item.id} />
                  <label>
                    Status
                    <select
                      name="status"
                      value={statusValue}
                      aria-label="Case status"
                      disabled={locked}
                      onChange={(event) => setStatusValue(event.target.value)}
                    >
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
                        {item.notes.map((entry) => (
                          <li key={entry.id}>
                            <strong>
                              {entry.by}
                              {entry.when ? <time>{entry.when}</time> : null}
                            </strong>
                            <span>{entry.body}</span>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="desk-safety-notes-empty">No staff notes yet.</p>
                    )}
                  </div>
                  <label>
                    New note
                    <input name="staff_note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} disabled={locked} placeholder="Add what you found this visit" />
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="hide_profile" checked={hidden} onChange={(event) => setHidden(event.target.checked)} disabled={locked} />
                    <span>
                      Hide reported profile
                      <small>Their profile leaves Discover. People already in their Inbox can still open it. Clear this and save to list them again. A profile the member paused also shows here, and clearing it lists them too.</small>
                    </span>
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" name="block_both" checked={blocked} onChange={(event) => setBlocked(event.target.checked)} disabled={locked} />
                    <span>
                      Block both sides
                      <small>Neither family can open the other profile or send a new interest. Clear this and save to lift the block.</small>
                    </span>
                  </label>
                  <label className="desk-check-row">
                    <input type="checkbox" checked={freezeDraft ?? frozen ?? false} onChange={(event) => setFreezeDraft(event.target.checked)} disabled={locked || frozen === null} />
                    <span>
                      Freeze their chat
                      <small>{frozen === null ? "Available once the current chat status is loaded." : "These two can no longer send messages. Earlier messages stay here for staff. Clear this and save to let them write again."}</small>
                    </span>
                  </label>
                  <button type="submit" className={btnPrimary} disabled={!canSave}>{saving ? "Saving…" : "Save"}</button>
                  {claimHint ? <p className="desk-save-state" role="status">{claimHint}</p> : null}
                  {message ? <p className="desk-save-state" role="alert">{message}</p> : null}
                  {stale ? <button type="button" className={btnPrimary} onClick={() => { onClose(); router.refresh(); }}>Reload reports</button> : null}
                </form>
              </div>
            </div>
          </div>,
          document.body,
        );
}

export function SafetyBoard({
  cases,
  meId,
  staff,
  admin = false,
  outOfRange = false,
}: {
  cases: SafetyLine[];
  meId: string | null;
  staff: { id: string; label: string }[];
  admin?: boolean;
  outOfRange?: boolean;
}) {
  const [opened, setOpened] = useState<SafetyLine | null>(null);
  const [notice, setNotice] = useState("");
  const [handlers, setHandlers] = useState<Record<string, { id: string; label: string }>>({});
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const meLabel = staff.find((person) => person.id === meId)?.label || "You";
  function rememberHandler(rowId: string, assigneeId?: string, label?: string) {
    if (!assigneeId) return;
    setHandlers((current) => ({
      ...current,
      [rowId]: { id: assigneeId, label: label || staff.find((person) => person.id === assigneeId)?.label || meLabel },
    }));
  }
  const base = cases.find((row) => row.id === opened?.id) ?? opened;
  const item = base
    ? {
        ...base,
        assignedTo: base.assignedTo ?? handlers[base.id]?.id ?? null,
        assignee: base.assignedTo ? base.assignee : handlers[base.id]?.label || "Unassigned",
      }
    : null;
  function open(event: MouseEvent<HTMLButtonElement>, row: SafetyLine) {
    event.currentTarget.focus();
    setNotice("");
    setOpened(row);
  }

  return (
    <>
      <p className={notice ? "desk-save-state" : "sr-only"} role="status" tabIndex={-1} ref={noticeRef}>{notice}</p>
      {cases.length ? <ul className="desk-ticket-list">
        {cases.map((row) => {
          const assignedTo = row.assignedTo ?? handlers[row.id]?.id ?? null;
          const assignee = row.assignedTo ? row.assignee : handlers[row.id]?.label || "Unassigned";
          return (
            <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line desk-safety-line`}>
              <button type="button" className="desk-ticket-hit" aria-haspopup="dialog" onClick={(event) => open(event, row)}>
                <span className="desk-ticket-name">{row.title}</span>
                <span className={`desk-pill ${row.statusClass}`}>{row.statusLabel}</span>
                <span className="desk-ticket-meta">
                  {row.when}
                  {row.hidden ? " · Hidden" : ""}
                  {row.blocked ? " · Blocked" : ""}
                </span>
              </button>
              <span className="desk-case-claim">
                {admin || !assignedTo ? (
                  <AssignBar
                    kind="safety"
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
              <button type="button" className="desk-ticket-open" aria-haspopup="dialog" onClick={(event) => open(event, row)}>
                View
              </button>
            </li>
          );
        })}
      </ul> : !outOfRange ? <p className="desk-empty">No reports match this status.</p> : null}
      {item ? (
        <SafetyDialog
          key={`${item.id}-${item.assignedTo ?? "none"}`}
          item={item}
          meId={meId}
          staff={staff}
          admin={admin}
          onClose={() => setOpened(null)}
          onTaken={(assigneeId, label) => rememberHandler(item.id, assigneeId, label)}
          onSaved={() => {
            setOpened(null);
            setNotice("Safety report saved.");
            requestAnimationFrame(() => {
              if (document.activeElement === document.body) noticeRef.current?.focus();
            });
          }}
        />
      ) : null}
    </>
  );
}
