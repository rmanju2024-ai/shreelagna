import { houseRoleLabel } from "@/lib/desk/breakdown";
import { requestCommentEntries, ticketStatusClass, ticketStatusLabel, type TicketNote } from "@/lib/desk/tickets";
import { formatIstDateTime } from "@/lib/time/ist";

function noteInstant(note: TicketNote & { when_label?: string }) {
  if (note.created_at) {
    const at = Date.parse(note.created_at);
    if (!Number.isNaN(at)) return at;
  }
  const label = String(note.when_label ?? "")
    .replace("·", "")
    .replace(/\bIST\b/, "GMT+0530")
    .trim();
  const at = Date.parse(label);
  return Number.isNaN(at) ? 0 : at;
}

export function TicketNoteTrail({
  id,
  notes,
  fallback,
}: {
  id: string;
  notes: TicketNote[];
  fallback?: string | null;
}) {
  const fromNotes = notes.map((note) => note.body.trim());
  const extras = requestCommentEntries(fallback)
    .filter((entry) => entry.text && !fromNotes.some((body) => body.trim() === entry.text))
    .map((entry, index) => {
      const fromMember = entry.when.startsWith("Member");
      const when = entry.when.replace(/^Member\s*·\s*/, "").trim();
      return {
        id: `resolution-${index}`,
        ticket_id: id,
        body: entry.text,
        created_at: "",
        actor_name: fromMember ? "Member" : "Staff",
        actor_role: null,
        ticket_status: null,
        when_label: when,
      } as TicketNote & { when_label?: string };
    });
  const trail = [...notes, ...extras].sort((a, b) => noteInstant(a) - noteInstant(b));

  if (!trail.length) {
    return <p className="desk-empty">No staff notes yet.</p>;
  }

  return (
    <ol className="desk-ticket-notes">
      {trail.map((note) => (
        <li key={note.id}>
          <p className="desk-ticket-note-by">
            <strong>{note.actor_name || "Staff"}</strong>
            {note.actor_role ? <span>{houseRoleLabel(note.actor_role)}</span> : null}
            {note.ticket_status ? (
              <span className={`desk-pill ${ticketStatusClass(note.ticket_status)}`}>
                {ticketStatusLabel(note.ticket_status)}
              </span>
            ) : null}
          </p>
          {note.created_at ? (
            <time dateTime={note.created_at}>{formatIstDateTime(note.created_at)}</time>
          ) : "when_label" in note && note.when_label ? (
            <time>{String(note.when_label)}</time>
          ) : (
            <time>Earlier note</time>
          )}
          <p>{note.body}</p>
        </li>
      ))}
    </ol>
  );
}
