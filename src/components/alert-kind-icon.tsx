/** One gold mark for every alert. The drawing changes; the frame does not. */
export function AlertKindIcon({ kind }: { kind: string }) {
  return (
    <span className="alerts-genz-icon" aria-hidden>
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {glyph(kind)}
      </svg>
    </span>
  );
}

function glyph(kind: string) {
  if (kind === "interest_received" || kind === "interest_sent" || kind === "interest_reply" || kind === "interest") {
    return <path d="M4 6h16v12H4z M4 7l8 6 8-6" />;
  }
  if (kind === "interest_accepted") {
    return <path d="M12 3l2.2 4.6L19 8.2l-3.5 3.4.8 4.9L12 14.8 7.7 16.5l.8-4.9L5 8.2l4.8-.6L12 3z" />;
  }
  if (kind === "profile_view") {
    return (
      <>
        <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" />
        <circle cx="12" cy="12" r="2.5" />
      </>
    );
  }
  if (kind === "shortlist") {
    return <path d="M12 19s-6.2-3.8-6.2-8A3.4 3.4 0 0 1 12 8.2 3.4 3.4 0 0 1 18.2 11c0 4.2-6.2 8-6.2 8z" />;
  }
  if (kind === "contact_view") {
    return <path d="M6 3h4l2 4-2 1a12 12 0 0 0 5 5l1-2 4 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-3z" />;
  }
  if (kind === "match") {
    return <path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2" />;
  }
  if (kind === "media_hold" || kind === "staff_review") {
    return (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v5M12 16h.01" />
      </>
    );
  }
  return (
    <>
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
      <path d="M10 18a2 2 0 0 0 4 0" />
    </>
  );
}
