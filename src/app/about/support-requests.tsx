"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { AssignBar } from "@/app/desk/queue-tools";
import { addMemberRequestNote } from "@/app/about/actions";
import { saveTicketWork } from "@/app/desk/tickets/actions";
import {
  memberRequestStatus,
  requestCommentEntries,
  ticketEnquiryLabel,
  ticketStatusClass,
  type MemberSupportRequest,
} from "@/lib/desk/tickets";

function when(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function CommentList({ resolution, member = false }: { resolution: string | null; member?: boolean }) {
  const entries = requestCommentEntries(resolution);
  if (!entries.length) return null;
  return (
    <section className="help-request-history" aria-label={member ? "From staff" : "Comments"}>
      <p className="help-request-label">{member ? "From staff" : "Comments"}</p>
      <ol>
        {entries.map((entry) => {
          const fromMember = entry.when.startsWith("Member");
          const when = fromMember ? entry.when.replace(/^Member\s*·\s*/, "") : entry.when;
          return (
            <li key={`${entry.when}-${entry.text}`}>
              <time>{fromMember ? (member ? "You" : "Member") : "Staff"}{when ? ` · ${when}` : ""}</time>
              <p>{entry.text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function MemberReply({ request }: { request: MemberSupportRequest }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  return (
    <form
      className="help-request-work"
      action={async (formData) => {
        setPhase("saving");
        const ok = await addMemberRequestNote(formData);
        if (!ok) {
          setPhase("failed");
          return;
        }
        setPhase("saved");
        router.refresh();
      }}
    >
      <input type="hidden" name="id" value={request.id} />
      <label>
        Your comment
        <textarea name="body" rows={3} maxLength={500} placeholder="Add a short note" />
      </label>
      <button type="submit" disabled={phase === "saving"}>
        {phase === "saving" ? "Sending…" : phase === "saved" ? "Sent" : phase === "failed" ? "Try again" : "Send"}
      </button>
    </form>
  );
}

function StaffHandle({ request }: { request: MemberSupportRequest }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  return (
    <form
      className="help-request-work"
      action={async (formData) => {
        setPhase("saving");
        try {
          await saveTicketWork(formData);
          const next = String(formData.get("status") || "new");
          setPhase("saved");
          router.push(`/about?tab=requests&status=${next}`);
          router.refresh();
        } catch {
          setPhase("failed");
        }
      }}
    >
      <input type="hidden" name="id" value={request.id} />
      <label>
        Status
        <select name="status" defaultValue={request.status || "new"}>
          <option value="new">Received</option>
          <option value="in_progress">In review</option>
          <option value="on_hold">Paused</option>
          <option value="done">Resolved</option>
        </select>
      </label>
      <label>
        Comment
        <textarea name="body" rows={3} maxLength={500} placeholder="What you did, or what the member should know" />
      </label>
      <button type="submit" disabled={phase === "saving"}>
        {phase === "saving" ? "Saving…" : phase === "saved" ? "Saved" : phase === "failed" ? "Try again" : "Save"}
      </button>
    </form>
  );
}

function RequestDialog({
  open,
  onClose,
  desk,
  meId,
}: {
  open: MemberSupportRequest | null;
  onClose: () => void;
  desk: boolean;
  meId: string | null;
}) {
  const [mounted, setMounted] = useState(false);
  const tone = open ? memberRequestStatus(open.status) : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted || !open || !tone) return null;
  return createPortal(
    <div className="help-request-layer" role="presentation" onClick={onClose}>
      <div
        className="help-request-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-request-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="help-request-modal-head">
          <div>
            <p className="browse-kicker">Support request</p>
            <h3 id="help-request-title">{ticketEnquiryLabel(open.enquiry_type)}</h3>
            <p className="help-request-meta">
              {when(open.created_at) ? <span>{when(open.created_at)}</span> : null}
              {desk && open.handler ? <span>{open.handler}</span> : null}
            </p>
          </div>
          <div className="help-request-head-actions">
            <span className={`desk-pill ${ticketStatusClass(open.status)}`}>{tone.label}</span>
            <button type="button" className="help-request-x" aria-label="Close" onClick={onClose}>
              ×
            </button>
          </div>
        </header>
        <div className="help-request-modal-body">
          <section className="help-request-note-card">
            <p className="help-request-label">{desk ? "Member note" : "Your note"}</p>
            <p className="help-request-note">{open.message}</p>
          </section>
          {desk ? (
            <>
              <CommentList resolution={open.resolution} />
              {open.assigned_to ? null : (
                <AssignBar kind="ticket" id={open.id} assignedTo={null} meId={meId} staff={[]} />
              )}
              <StaffHandle request={open} />
            </>
          ) : (
            <>
              <p className="help-request-hint">{tone.hint}</p>
              <CommentList resolution={open.resolution} member />
              {open.status === "done" ? null : <MemberReply request={open} />}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function SupportRequestRow({
  request,
  desk,
  meId,
}: {
  request: MemberSupportRequest;
  desk: boolean;
  meId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const status = memberRequestStatus(request.status);
  return (
    <>
      <div className={desk ? "account-hub-row help-staff-request" : undefined}>
        <button type="button" className={desk ? "help-staff-open" : "account-hub-row"} onClick={() => setOpen(true)}>
          <em className="account-hub-ico" aria-hidden>
            <FieldMark label="Contact" />
          </em>
          <span className="account-hub-row-copy">
            <strong>{ticketEnquiryLabel(request.enquiry_type)}</strong>
            <small>{status.label}</small>
          </span>
          {desk ? null : (
            <span className="account-hub-go" aria-hidden>
              →
            </span>
          )}
        </button>
        {desk ? (
          <span className="help-staff-claim">
            {request.assigned_to ? (
              <span className="desk-pill is-hold">{request.handler || "Staff"}</span>
            ) : (
              <AssignBar kind="ticket" id={request.id} assignedTo={null} meId={meId} staff={[]} />
            )}
          </span>
        ) : null}
        {desk ? (
          <button type="button" className="account-hub-go help-staff-go" onClick={() => setOpen(true)} aria-label="Open request">
            →
          </button>
        ) : null}
      </div>
      <RequestDialog open={open ? request : null} onClose={() => setOpen(false)} desk={desk} meId={meId} />
    </>
  );
}

const STATUS_FILTER = [
  { id: "new", label: "Received" },
  { id: "in_progress", label: "In review" },
  { id: "on_hold", label: "Paused" },
  { id: "done", label: "Resolved" },
  { id: "all", label: "All" },
];

export function SupportRequests({
  requests,
  desk = false,
  meId = null,
  status = "new",
}: {
  requests: MemberSupportRequest[];
  desk?: boolean;
  meId?: string | null;
  status?: string;
}) {
  const router = useRouter();
  function showStatus(next: string) {
    router.push(`/about?tab=requests&status=${next}`);
  }
  return (
    <section className="help-requests" aria-label={desk ? "Requests" : "Your requests"}>
      <h2>{desk ? "Requests" : "Your requests"}</h2>
      {desk ? (
        <form
          className="desk-id-search help-request-filter"
          action="/about"
          method="get"
          onSubmit={(event) => {
            event.preventDefault();
            const picked = new FormData(event.currentTarget).get("status");
            showStatus(String(picked || "new"));
          }}
        >
          <input type="hidden" name="tab" value="requests" />
          <label>
            Status
            <select name="status" value={status} onChange={(event) => showStatus(event.target.value)}>
              {STATUS_FILTER.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </form>
      ) : null}
      {requests.length ? (
        <ul className="account-hub-list">
          {requests.map((row) => (
            <li key={row.id}>
              <SupportRequestRow request={row} desk={desk} meId={meId} />
            </li>
          ))}
        </ul>
      ) : (
        <p>{desk ? "No requests in this list." : "When you write to staff, each request will list here with its status."}</p>
      )}
    </section>
  );
}
