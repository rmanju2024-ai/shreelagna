"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function ChangeLogRow({
  when,
  who,
  field,
  from,
  to,
}: {
  when: string;
  who: string;
  field: string;
  from: string;
  to: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <tr>
      <td>{when}</td>
      <td>{who}</td>
      <td>{field}</td>
      <td>
        <LogClip label="Previous" text={from} onOpen={() => setOpen(true)} />
      </td>
      <td>
        <LogClip label="Updated" text={to} onOpen={() => setOpen(true)} />
      </td>
      {open ? (
        <ChangeLogDialog when={when} who={who} field={field} from={from} to={to} onClose={() => setOpen(false)} />
      ) : null}
    </tr>
  );
}

function ChangeLogDialog({
  when,
  who,
  field,
  from,
  to,
  onClose,
}: {
  when: string;
  who: string;
  field: string;
  from: string;
  to: string;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div className="profile-log-pop" role="dialog" aria-modal="true" aria-label={`${field} change`}>
      <header>
        <div>
          <p>{who}</p>
          <h3>{field}</h3>
        </div>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </header>
      <p className="profile-log-pop-when">{when}</p>
      <div>
        <h4>Previous</h4>
        <p>{from}</p>
      </div>
      <div>
        <h4>Updated</h4>
        <p>{to}</p>
      </div>
    </div>,
    document.body,
  );
}

function LogClip({ label, text, onOpen }: { label: string; text: string; onOpen: () => void }) {
  return (
    <button type="button" className="profile-log-clip" onClick={onOpen} aria-label={`${label}. Open full text.`}>
      <span>{text}</span>
      <em>{text}</em>
    </button>
  );
}
