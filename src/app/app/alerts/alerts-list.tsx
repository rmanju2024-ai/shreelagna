"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertKindIcon } from "@/components/alert-kind-icon";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import { pageCount, pageItems, PROFILE_PAGE_SIZE } from "@/lib/match/inbox-card";
import { btnGhost } from "@/lib/ui/classes";

export type AlertRow = {
  id: string;
  unread: boolean;
  name: string;
  detail: string;
  when: string;
  createdAt: string;
  photo: string | null;
  href: string | null;
  kind: string;
};

export function AlertsList({ alerts }: { alerts: AlertRow[] }) {
  const [page, setPage] = useState(1);
  if (!alerts.length) {
    return (
      <div className="sx-empty alerts-genz-empty">
        <span aria-hidden>✦</span>
        <div>
          <h3>No alerts yet</h3>
        </div>
      </div>
    );
  }
  const pages = pageCount(alerts.length);
  const current = Math.min(page, pages);
  const shown = pageItems(alerts, current);
  return (
    <div className="alerts-genz inbox-alerts">
      <ul className="alert-list alerts-genz-list">
        {shown.map((note) => {
          const inner = (
            <>
              <AlertKindIcon kind={note.kind} />
              <ChatAvatar name={note.name} src={note.photo} />
              <span className="alert-copy">
                <time className="alert-when" dateTime={note.createdAt}>{note.when}</time>
                <span className="alert-line">
                  <b>{note.name}</b> {note.detail}
                </span>
                <span className="alerts-genz-meta">
                  <span>Open →</span>
                </span>
              </span>
              {note.unread ? <span className="alert-dot" aria-label="Unread" /> : null}
            </>
          );
          return (
            <li key={note.id}>
              {note.href ? (
                <Link href={note.href} className={`alert-card${note.unread ? " is-new" : ""}`}>{inner}</Link>
              ) : (
                <div className={`alert-card${note.unread ? " is-new" : ""}`}>{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
      {pages > 1 ? (
        <nav className="sx-pager" aria-label="Alert pages">
          {current > 1 ? (
            <button type="button" className={btnGhost} onClick={() => setPage(current - 1)}>Previous</button>
          ) : (
            <span />
          )}
          <p>Page {current} of {pages} · {PROFILE_PAGE_SIZE} per page</p>
          {current < pages ? (
            <button type="button" className={btnGhost} onClick={() => setPage(current + 1)}>Next</button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
