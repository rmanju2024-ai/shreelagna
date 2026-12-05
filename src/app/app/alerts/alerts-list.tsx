"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertKindIcon } from "@/components/alert-kind-icon";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import { acknowledgeAlerts } from "@/app/app/alerts/seen-actions";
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

function AlertCard({ note, newOnEntry }: { note: AlertRow; newOnEntry: boolean }) {
  const isNew = note.unread || newOnEntry;
  const className = `alert-card${isNew ? " is-new" : ""}`;
  const content = (
    <>
      <AlertKindIcon kind={note.kind} />
      <ChatAvatar name={note.name} src={note.photo} />
      <span className="alert-copy">
        <time className="alert-when" dateTime={note.createdAt}>{note.when}</time>
        <span className="alert-line"><b>{note.name}</b> {note.detail}</span>
        {note.href ? <span className="alerts-genz-meta"><span>Open →</span></span> : null}
      </span>
      {isNew ? <span className="alert-dot" role="img" aria-label={note.unread ? "Unread" : "New on this visit"} /> : null}
    </>
  );
  return note.href ? <Link href={note.href} className={className}>{content}</Link> : <div className={className}>{content}</div>;
}

export function AlertsList({
  profileId, alerts, loadFailed = false,
}: { profileId: string; alerts: AlertRow[]; loadFailed?: boolean }) {
  const search = useSearchParams();
  const list = useRef<HTMLUListElement>(null);
  const visitStarted = useRef(false);
  const lastAttempt = useRef("");
  const [retry, setRetry] = useState(0);
  const [readError, setReadError] = useState(false);
  const [acknowledging, startAcknowledgement] = useTransition();
  const [newOnEntry] = useState(() => new Map(alerts.filter((row) => row.unread).map(({ id, createdAt }) => [id, createdAt])));
  const unread = useMemo(() => alerts.filter((row) => row.unread).map(({ id, createdAt }) => ({ id, createdAt })), [alerts]);

  useEffect(() => {
    if (acknowledging || readError || (loadFailed && !unread.length)) return;
    const firstView = !visitStarted.current;
    if (!firstView && !unread.length) return;
    const attempt = JSON.stringify([unread, retry]);
    if (lastAttempt.current === attempt) return;
    lastAttempt.current = attempt;
    visitStarted.current = true;
    startAcknowledgement(async () => {
      for (let from = 0; from < Math.max(1, unread.length); from += 1000) {
        const saved = await acknowledgeAlerts({
          profileId, rows: unread.slice(from, from + 1000), firstView: firstView && from === 0,
        }).catch(() => false);
        if (!saved) {
          if (firstView && from === 0) visitStarted.current = false;
          setReadError(true);
          break;
        }
      }
    });
  }, [profileId, unread, retry, acknowledging, readError, loadFailed]);

  const pages = pageCount(alerts.length);
  const rawPage = search.get("page") ?? "";
  const current = /^\d+$/.test(rawPage) ? Math.min(Math.max(1, Number(rawPage)), pages) : 1;
  const shown = pageItems(alerts, current);
  function changePage(page: number) {
    const url = new URL(window.location.href);
    if (page === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(page));
    window.history.replaceState(null, "", url);
    list.current?.focus();
  }

  return (
    <div className="alerts-genz inbox-alerts">
      {loadFailed ? (
        <p className="alerts-genz-hint" role="status">
          Couldn’t load all your alerts. <a href="/app/alerts" className={btnGhost}>Try again</a>
        </p>
      ) : null}
      {readError ? (
        <p className="alerts-genz-hint" role="status">
          Couldn’t update alert status.{" "}
          <button type="button" className={btnGhost} onClick={() => { setReadError(false); setRetry((count) => count + 1); }}>Retry</button>
        </p>
      ) : null}
      {!alerts.length ? loadFailed ? null : (
        <div className="sx-empty alerts-genz-empty">
          <span aria-hidden>✦</span>
          <div>
            <h3>No alerts yet</h3>
          </div>
        </div>
      ) : (
        <ul ref={list} tabIndex={-1} aria-label="Recent alerts" className="alert-list alerts-genz-list">
          {shown.map((note) => (
            <li key={note.id}>
              <AlertCard note={note} newOnEntry={newOnEntry.get(note.id) === note.createdAt} />
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="sx-pager" aria-label="Alert pages">
          {current > 1 ? (
            <button type="button" className={btnGhost} onClick={() => changePage(current - 1)}>Previous</button>
          ) : (
            <span />
          )}
          <p aria-live="polite">Page {current} of {pages} · {PROFILE_PAGE_SIZE} per page</p>
          {current < pages ? (
            <button type="button" className={btnGhost} onClick={() => changePage(current + 1)}>Next</button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
