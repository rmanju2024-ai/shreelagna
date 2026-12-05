import { houseRoleLabel } from "@/lib/desk/breakdown";
import { ticketStatusClass, ticketStatusLabel, type TicketNote, type TicketReply } from "@/lib/desk/tickets";
import { formatIstDateTime } from "@/lib/time/ist";

export function TicketNoteTrail({
  notes,
  fallback,
}: {
  notes: TicketNote[] | null;
  fallback?: string | null;
}) {
  return (
    <section aria-label="Private Desk notes">
      <h3>Private Desk notes</h3>
      {notes === null ? <p className="desk-empty" role="status">Could not load private notes.</p> : notes.length ? (
        <ol className="desk-ticket-notes">
          {notes.map((note) => (
            <li key={note.id}>
              <p className="desk-ticket-note-by">
                <strong>{note.actor_name || "Unknown author"}</strong>
                {note.actor_role ? <span>{houseRoleLabel(note.actor_role)}</span> : null}
                {note.ticket_status ? (
                  <span className={`desk-pill ${ticketStatusClass(note.ticket_status)}`}>
                    {ticketStatusLabel(note.ticket_status)}
                  </span>
                ) : null}
              </p>
              <time dateTime={note.created_at}>{formatIstDateTime(note.created_at)}</time>
              <p className="whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ol>
      ) : <p className="desk-empty">No private notes yet.</p>}
      {fallback ? (
        <details>
          <summary>Earlier history (Desk only)</summary>
          <p className="whitespace-pre-wrap">{fallback}</p>
        </details>
      ) : null}
    </section>
  );
}

export function TicketReplyTrail({ replies }: { replies: TicketReply[] | null }) {
  return (
    <section aria-label="Member conversation">
      <h3>Member conversation</h3>
      {replies === null ? <p className="desk-empty" role="status">Could not load member replies.</p> : replies.length ? (
        <ol className="desk-ticket-notes">
          {replies.map((reply) => (
            <li key={reply.id}>
              <p className="desk-ticket-note-by"><strong>{reply.sender === "member" ? "Member" : "Staff"}</strong></p>
              <time dateTime={reply.created_at}>{formatIstDateTime(reply.created_at)}</time>
              <p className="whitespace-pre-wrap">{reply.body}</p>
            </li>
          ))}
        </ol>
      ) : <p className="desk-empty">No replies yet.</p>}
    </section>
  );
}
