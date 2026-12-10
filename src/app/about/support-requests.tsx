"use client";

import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { addMemberRequestNote } from "@/app/about/actions";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import {
  isOpenTicket,
  memberRequestStatus,
  ticketEnquiryLabel,
  ticketStatusClass,
  type MemberSupportRequest,
  type TicketReply,
} from "@/lib/desk/tickets";
import { formatIstDateTime } from "@/lib/time/ist";

function ReplyList({ replies }: { replies: TicketReply[] }) {
  if (!replies.length) return null;
  return (
    <section className="help-request-history" aria-label="Conversation">
      <p className="help-request-label">Conversation</p>
      <ol>
        {replies.map((reply) => (
          <li key={reply.id}>
            <time dateTime={reply.created_at}>
              {reply.sender === "member" ? "You" : "Staff"} · {formatIstDateTime(reply.created_at)}
            </time>
            <p className="whitespace-pre-wrap wrap-anywhere">{reply.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function MemberReply({ request }: { request: MemberSupportRequest }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [draft, setDraft] = useState("");
  return (
    <form
      className="help-request-work"
      onSubmit={async (event) => {
        event.preventDefault();
        if (phase === "saving" || !draft.trim()) return;
        const formData = new FormData(event.currentTarget);
        setPhase("saving");
        try {
          if (!await addMemberRequestNote(formData)) {
            setPhase("failed");
            router.refresh();
            return;
          }
          setDraft("");
          setPhase("saved");
          router.refresh();
        } catch {
          setPhase("failed");
          router.refresh();
        }
      }}
    >
      <input type="hidden" name="id" value={request.id} />
      <label>
        Your reply
        <textarea
          name="body"
          rows={3}
          maxLength={500}
          value={draft}
          required
          readOnly={phase === "saving"}
          onChange={(event) => {
            setDraft(event.target.value);
            setPhase("idle");
          }}
        />
      </label>
      <button type="submit" disabled={phase === "saving" || !draft.trim()}>Send reply</button>
      <p role="status">
        {phase === "saving" ? "Sending…" : phase === "saved" ? "Reply sent." : phase === "failed" ? "Could not send your reply. Try again if the request is still open." : null}
      </p>
    </form>
  );
}

function RequestDialog({
  request,
  onClose,
}: {
  request: MemberSupportRequest;
  onClose: () => void;
}) {
  const tone = memberRequestStatus(request.status);
  const ref = useTicketDialog(request.id, onClose);
  const submittedAt = formatIstDateTime(request.created_at);

  return createPortal(
    <div className="help-request-layer" role="presentation" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        className="help-request-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-request-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="help-request-modal-head">
          <div>
            <p className="browse-kicker">Support request</p>
            <h3 id="help-request-title">{ticketEnquiryLabel(request.enquiry_type)}</h3>
            {submittedAt ? <p className="help-request-meta"><time dateTime={request.created_at}>{submittedAt}</time></p> : null}
          </div>
          <div className="help-request-head-actions">
            <span className={`desk-pill ${ticketStatusClass(request.status)}`}>{tone.label}</span>
            <button type="button" className="help-request-x" data-dialog-close aria-label="Close" onClick={onClose}>
              ×
            </button>
          </div>
        </header>
        <div className="help-request-modal-body">
          <section className="help-request-note-card">
            <p className="help-request-label">Your note</p>
            <p className="help-request-note">{request.message}</p>
          </section>
          <p className="help-request-hint">{tone.hint}</p>
          <ReplyList replies={request.replies} />
          {isOpenTicket(request.status) ? <MemberReply request={request} /> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SupportRequestRow({ request }: { request: MemberSupportRequest }) {
  const [open, setOpen] = useState(false);
  const status = memberRequestStatus(request.status);
  const submittedAt = formatIstDateTime(request.created_at);
  const labelId = useId();
  const statusId = useId();
  return (
    <>
      <button type="button" className="account-hub-row" aria-haspopup="dialog" aria-labelledby={`${labelId} ${statusId}`} onClick={() => setOpen(true)}>
        <em className="account-hub-ico" aria-hidden>
          <FieldMark label="Contact" />
        </em>
        <span className="account-hub-row-copy">
          <strong id={labelId}>{ticketEnquiryLabel(request.enquiry_type)}</strong>
          <small id={statusId} className="wrap-anywhere">
            {status.label}{submittedAt ? <> · <time dateTime={request.created_at}>{submittedAt}</time></> : null}
          </small>
        </span>
        <span className="account-hub-go" aria-hidden>→</span>
      </button>
      {open ? <RequestDialog request={request} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function SupportRequests({
  requests,
  requestsError = false,
}: {
  requests: MemberSupportRequest[];
  requestsError?: boolean;
}) {
  return (
    <section className="help-requests" aria-label="Your requests">
      <h2>Your requests</h2>
      {requestsError ? (
        <p role="status">Could not load your requests. Refresh the page to try again.</p>
      ) : requests.length ? (
        <ul className="account-hub-list">
          {requests.map((row) => (
            <li key={row.id}>
              <SupportRequestRow request={row} />
            </li>
          ))}
        </ul>
      ) : (
        <p>Requests you send while signed in will appear here with their status.</p>
      )}
    </section>
  );
}
