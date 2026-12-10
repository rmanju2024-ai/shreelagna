"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { AssignBar } from "@/app/desk/queue-tools";
import { TicketNoteTrail, TicketReplyTrail } from "@/app/desk/tickets/ticket-status";
import { canEditDeskWork, deskClaimHint } from "@/lib/desk/claim";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { ticketProfileLabel } from "@/lib/desk/ticket-contact-label";
import type { DeskTicketRow } from "@/lib/desk/ticket-rows";
import { TICKET_STATUSES, ticketEnquiryLabel, ticketStatusClass, ticketStatusLabel, type TicketNote, type TicketReply } from "@/lib/desk/tickets";
import { useSafeRouter } from "@/lib/nav/safe-router";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import { saveTicketWork } from "./actions";

const subscribeToMount = () => () => {};
const mountedClient = () => true;
const mountedServer = () => false;

function TicketWorkForm({
  ticket,
  notes,
  replies,
  assignedTo,
  meId,
}: {
  ticket: DeskTicketRow;
  notes: TicketNote[] | null;
  replies: TicketReply[] | null;
  assignedTo: string | null;
  meId: string | null;
}) {
  const router = useSafeRouter();
  const [statusDraft, setStatusDraft] = useState<{ value: string; expected: string } | null>(null);
  const [replyText, setReplyText] = useState("");
  const [noteText, setNoteText] = useState("");
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "stale" | "unassigned" | "held" | "failed">("idle");
  const formRef = useRef<HTMLFormElement>(null);
  const currentStatus = ticket.status ?? "new";
  const status = statusDraft?.value ?? currentStatus;
  const statusChanged = Boolean(statusDraft && statusDraft.value !== statusDraft.expected);
  const dirty = statusChanged || Boolean(replyText.trim()) || Boolean(noteText.trim());
  const editable = canEditDeskWork(assignedTo, meId);
  const claimHint = deskClaimHint(assignedTo, meId);
  const locked = !editable || phase === "saving";
  const canSave = editable && dirty && phase !== "saving";

  async function saveNote() {
    const form = formRef.current;
    if (!form || phase === "saving" || !editable || !dirty) return;
    const data = new FormData(form);
    if (!statusDraft || status === statusDraft.expected) data.delete("status");
    else data.set("expected_status", statusDraft.expected);
    if (!data.has("status") && !String(data.get("note") ?? "").trim() && !String(data.get("reply") ?? "").trim()) return;
    setPhase("saving");
    try {
      const result = await saveTicketWork(data);
      if (result !== "saved") {
        setPhase(result);
        if (result === "stale") {
          setStatusDraft(null);
          router?.refresh();
        }
        return;
      }
      setReplyText("");
      setNoteText("");
      setStatusDraft(null);
      setPhase("saved");
    } catch {
      setPhase("failed");
    }
  }

  return (
    <form
      ref={formRef}
      className={`${cardClass} card-3d desk-case desk-ticket-work-form`}
      onChange={() => { if (phase !== "saving") setPhase("idle"); }}
      onSubmit={(event) => {
        event.preventDefault();
        void saveNote();
      }}
    >
      <input type="hidden" name="id" value={String(ticket.id)} />
      <TicketReplyTrail replies={replies} />
      <TicketNoteTrail notes={notes} fallback={ticket.resolution} />
      <label className="desk-ticket-note-label">
        Status
        <select
          name="status"
          value={status}
          className={inputClass}
          aria-label="Ticket status"
          disabled={locked}
          onChange={(event) => setStatusDraft({ value: event.target.value, expected: currentStatus })}
        >
          {TICKET_STATUSES.map((item) => (
            <option key={item} value={item}>
              {ticketStatusLabel(item)}
            </option>
          ))}
        </select>
      </label>
      {ticket.owner_verified ? (
        <label className="desk-ticket-note-label">
          Reply to member (visible in Your requests)
          <textarea
            name="reply"
            className={inputClass}
            rows={4}
            maxLength={2000}
            readOnly={locked}
            value={replyText}
            onChange={(event) => setReplyText(event.target.value)}
            aria-label="Reply to member"
          />
        </label>
      ) : (
        <p className="desk-empty">No verified member account is linked. Use the contact details to reply outside Desk.</p>
      )}
      <label className="desk-ticket-note-label">
        Private note (Desk only)
        <textarea
          name="note"
          className={inputClass}
          rows={4}
          maxLength={2000}
          readOnly={locked}
          value={noteText}
          onChange={(event) => setNoteText(event.target.value)}
          aria-label="Private note"
        />
      </label>
      <button type="submit" className={btnPrimary} disabled={!canSave} aria-busy={phase === "saving"}>
        {phase === "saving" ? "Saving…" : phase === "saved" ? "Saved" : "Save"}
      </button>
      {claimHint ? <p className="desk-save-state" role="status">{claimHint}</p> : null}
      {phase === "saving" ? <p className="desk-save-state" role="status">Saving ticket changes.</p> : null}
      {phase === "saved" ? <p className="desk-save-state" role="status">Saved.</p> : null}
      {phase === "stale" ? <p className="desk-save-state" role="status">Another staff member changed the status. Check the latest status before saving. Your text was kept.</p> : null}
      {phase === "unassigned" ? <p className="desk-save-state" role="status">Take this ticket before changing status or adding notes.</p> : null}
      {phase === "held" ? <p className="desk-save-state" role="status">Only the assigned staff member can change status or add notes.</p> : null}
      {phase === "failed" ? <p className="desk-save-state" role="status">Could not save. Try again.</p> : null}
    </form>
  );
}

export function TicketBoard({
  tickets,
  extra,
  historyId,
  notes,
  replies,
  staff = [],
  meLabel = "Staff",
  meId = null,
  admin = false,
  children,
}: {
  tickets: DeskTicketRow[];
  extra?: DeskTicketRow | null;
  historyId?: string;
  notes: TicketNote[] | null;
  replies: TicketReply[] | null;
  staff?: { id: string; label: string }[];
  meLabel?: string;
  meId?: string | null;
  admin?: boolean;
  children: React.ReactNode;
}) {
  const router = useSafeRouter();
  const path = usePathname() ?? "/desk/tickets";
  const params = useSearchParams();
  const mounted = useSyncExternalStore(subscribeToMount, mountedClient, mountedServer);
  const [opening, startOpening] = useTransition();
  const [handlers, setHandlers] = useState<Record<string, { id: string; label: string }>>({});
  function rememberHandler(rowId: string, assigneeId?: string, label?: string) {
    if (!assigneeId) return;
    setHandlers((current) => ({
      ...current,
      [rowId]: { id: assigneeId, label: label || staff.find((person) => person.id === assigneeId)?.label || meLabel },
    }));
  }
  function handlerName(row: { id?: string; assigned_to?: string | null; assigned_name?: string | null }) {
    const id = String(row.id ?? "");
    return handlers[id]?.label || row.assigned_name || staff.find((person) => person.id === row.assigned_to)?.label || "Unassigned";
  }
  function handlerId(row: { id?: string; assigned_to?: string | null }) {
    const id = String(row.id ?? "");
    return row.assigned_to ? String(row.assigned_to) : handlers[id]?.id ?? null;
  }
  const openId = params.get("open");
  const ticket = extra?.id === openId ? extra : null;
  function go(href: string) {
    if (router) {
      router.replace(href, { scroll: false });
      return;
    }
    if (typeof window !== "undefined") window.location.assign(href);
  }
  function close() {
    const q = new URLSearchParams(params.toString());
    q.delete("open");
    const next = q.toString();
    go(next ? `${path}?${next}` : path);
  }

  function open(id: string) {
    const q = new URLSearchParams(params.toString());
    q.set("open", id);
    startOpening(() => go(`${path}?${q.toString()}`));
  }

  const dialogRef = useTicketDialog(mounted ? ticket?.id ?? null : null, close);

  const dialog =
    ticket && mounted
      ? createPortal(
          <div className="desk-ticket-layer" role="presentation" onClick={close}>
            <div
              ref={dialogRef}
              tabIndex={-1}
              className="desk-ticket-modal card-3d"
              role="dialog"
              aria-modal="true"
              aria-labelledby="desk-ticket-title"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <header className="desk-ticket-modal-head">
                <div>
                  <p className="browse-kicker">{ticketEnquiryLabel(String(ticket.enquiry_type ?? ""))}</p>
                  <h2 id="desk-ticket-title">{String(ticket.name)}</h2>
                  <p className="desk-ticket-meta">
                    {formatIstDateTime(String(ticket.created_at))}
                    {ticket.city ? ` · ${ticket.city}` : ""}
                  </p>
                </div>
                <div className="help-request-head-actions">
                  <span className={`desk-pill ${ticketStatusClass(String(ticket.status ?? ""))}`}>
                    {ticketStatusLabel(String(ticket.status ?? ""))}
                  </span>
                  <button type="button" className="help-request-x" aria-label="Close" data-dialog-close onClick={close}>
                    ×
                  </button>
                </div>
              </header>

              <div className="desk-ticket-modal-grid">
                <article className={`${cardClass} card-3d desk-case`}>
                  <dl className="desk-ticket-facts">
                    <div>
                      <dt>Sent by</dt>
                      <dd>{String(ticket.name || "—")}</dd>
                    </div>
                    {ticket.profile_id || ticket.profile_name || ticket.profile_code ? (
                      <div>
                        <dt>Profile</dt>
                        <dd>
                          {ticket.profile_id ? (
                            <Link href={`/desk/people?open=${ticket.profile_id}&peek=profile`}>
                              {ticketProfileLabel(ticket) || "Open profile"}
                            </Link>
                          ) : (
                            ticketProfileLabel(ticket) || "—"
                          )}
                        </dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>Handling</dt>
                      <dd className="desk-case-handle">
                        {admin ? null : <span>{handlerName(ticket)}</span>}
                        {admin || !handlerId(ticket) ? (
                          <AssignBar
                            kind="ticket"
                            id={String(ticket.id)}
                            assignedTo={handlerId(ticket)}
                            meId={meId}
                            status={ticket.status}
                            staff={staff}
                            admin={admin}
                            onTaken={(assigneeId, label) => rememberHandler(String(ticket.id), assigneeId, label)}
                          />
                        ) : null}
                      </dd>
                    </div>
                    <div>
                      <dt>City</dt>
                      <dd>{String(ticket.city || "—")}</dd>
                    </div>
                    <div>
                      <dt>Email</dt>
                      <dd>
                        {ticket.email ? (
                          <a href={`mailto:${ticket.email}`}>{ticket.email}</a>
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Mobile</dt>
                      <dd>
                        {ticket.mobile ? (
                          <a href={`tel:${String(ticket.mobile).replace(/\s+/g, "")}`}>{ticket.mobile}</a>
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                    <div className="desk-ticket-field-wide">
                      <dt>Message</dt>
                      <dd className="desk-case-body">{String(ticket.message || "No message")}</dd>
                    </div>
                  </dl>
                </article>

                <TicketWorkForm
                  key={`${ticket.id}-${handlerId(ticket) || "none"}`}
                  ticket={ticket}
                  notes={historyId === ticket.id ? notes : null}
                  replies={historyId === ticket.id ? replies : null}
                  assignedTo={handlerId(ticket)}
                  meId={meId}
                />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {opening ? <p className="desk-save-state" role="status">Opening ticket…</p> : null}
      <ul className="desk-ticket-list">
        {tickets.map((row) => {
          const profileLine = ticketProfileLabel(row);
          return (
          <li key={String(row.id)} className={`${cardClass} card-3d desk-ticket-row desk-case-line`}>
            <button type="button" className="desk-ticket-hit" aria-haspopup="dialog" onClick={() => open(String(row.id))}>
              <span className="desk-ticket-name">{String(row.name)}</span>
              <span className={`desk-pill ${ticketStatusClass(String(row.status ?? ""))}`}>
                {ticketStatusLabel(String(row.status ?? ""))}
              </span>
              <span className="desk-ticket-meta">
                {ticketEnquiryLabel(String(row.enquiry_type ?? ""))}
                {profileLine ? ` · ${profileLine}` : ""}
                {" · "}
                {formatIstDateTime(String(row.created_at))}
              </span>
            </button>
            <span className="desk-case-claim">
              {admin || !handlerId(row) ? (
                <AssignBar
                  kind="ticket"
                  id={String(row.id)}
                  assignedTo={handlerId(row)}
                  meId={meId}
                  status={row.status}
                  staff={staff}
                  admin={admin}
                  onTaken={(assigneeId, label) => rememberHandler(String(row.id), assigneeId, label)}
                />
              ) : (
                <span className="desk-pill is-hold">{handlerName(row)}</span>
              )}
            </span>
            <button type="button" className="desk-ticket-open" aria-haspopup="dialog" onClick={() => open(String(row.id))}>
              View
            </button>
          </li>
          );
        })}
      </ul>
      {children}
      {dialog}
    </>
  );
}
