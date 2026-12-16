"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AlertKindIcon } from "@/components/alert-kind-icon";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import { acknowledgeAlerts } from "@/app/app/alerts/seen-actions";
import { LiveRefresh } from "@/components/live-refresh";
import { pageCount, pageItems, PROFILE_PAGE_SIZE } from "@/lib/match/inbox-card";
import { btnClose, btnGhost, btnPrimary } from "@/lib/ui/classes";
import { useIsClient } from "@/lib/ui/use-is-client";

export type ExpertAlertPopup = {
  kicker?: string;
  title?: string;
  note: string;
  profileName: string;
  memberCode: string;
  profileHref: string | null;
};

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
  expertPopup?: ExpertAlertPopup | null;
};

function ExpertNoteDialog({
  note,
  onClose,
}: {
  note: ExpertAlertPopup;
  onClose: () => void;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const identity = [note.profileName, note.memberCode].filter(Boolean).join(" · ");

  return (
    <div className="expert-note-layer" role="presentation" onClick={onClose}>
      <div
        className="expert-note-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="expert-note-title"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="expert-note-kicker">{note.kicker ?? "House review"}</p>
        <h2 id="expert-note-title">{note.title ?? "Expert's note"}</h2>
        {identity ? <p className="expert-note-profile">{identity}</p> : null}
        <blockquote className="expert-note-body">{note.note}</blockquote>
        <div className="expert-note-actions">
          {note.profileHref ? (
            <Link href={note.profileHref} className={btnPrimary} onClick={onClose}>
              Go to profile
            </Link>
          ) : null}
          <button type="button" className={btnClose} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function AlertCard({
  note,
  newOnEntry,
  onOpenExpert,
}: {
  note: AlertRow;
  newOnEntry: boolean;
  onOpenExpert: (popup: ExpertAlertPopup) => void;
}) {
  const isNew = note.unread || newOnEntry;
  const className = `alert-card${isNew ? " is-new" : ""}`;
  const popup: ExpertAlertPopup | null = note.expertPopup ?? (note.href ? {
    kicker: "Alert",
    title: note.name,
    note: note.detail,
    profileName: "",
    memberCode: "",
    profileHref: note.href,
  } : null);
  const openLabel = note.expertPopup ? "Read note →" : note.href ? "View →" : null;
  const content = (
    <>
      <AlertKindIcon kind={note.kind} />
      <ChatAvatar name={note.name} src={note.photo} />
      <span className="alert-copy">
        <time className="alert-when" dateTime={note.createdAt}>{note.when}</time>
        <span className="alert-line"><b>{note.name}</b> {note.detail}</span>
        {openLabel ? <span className="alerts-genz-meta"><span>{openLabel}</span></span> : null}
      </span>
      {isNew ? <span className="alert-dot" role="img" aria-label={note.unread ? "Unread" : "New on this visit"} /> : null}
    </>
  );

  if (popup) {
    return (
      <button type="button" className={`${className} is-button`} onClick={() => onOpenExpert(popup)}>
        {content}
      </button>
    );
  }

  return <div className={className}>{content}</div>;
}
export function AlertsList({
  profileId, alerts, loadFailed = false,
}: { profileId: string; alerts: AlertRow[]; loadFailed?: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const mounted = useIsClient();
  const list = useRef<HTMLUListElement>(null);
  const visitStarted = useRef(false);
  const lastAttempt = useRef("");
  const [retry, setRetry] = useState(0);
  const [readError, setReadError] = useState(false);
  const [expertNote, setExpertNote] = useState<ExpertAlertPopup | null>(null);
  const scrollBefore = useRef(0);
  const openNote = (popup: ExpertAlertPopup) => {
    scrollBefore.current = window.scrollY;
    setExpertNote(popup);
  };
  const closeNote = () => {
    setExpertNote(null);
    const y = scrollBefore.current;
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      requestAnimationFrame(() => window.scrollTo(0, y));
    });
  };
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
      let savedAny = false;
      for (let from = 0; from < Math.max(1, unread.length); from += 1000) {
        const saved = await acknowledgeAlerts({
          profileId, rows: unread.slice(from, from + 1000), firstView: firstView && from === 0,
        }).catch(() => false);
        if (!saved) {
          if (firstView && from === 0) visitStarted.current = false;
          setReadError(true);
          break;
        }
        savedAny = true;
      }
      // Drop header / Inbox counts immediately — don't wait for ChromeSync's throttle.
      if (savedAny) router.refresh();
    });
  }, [profileId, unread, retry, acknowledging, readError, loadFailed, router]);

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
      <LiveRefresh tables={["notices", "interests"]} debounceMs={80} />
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
              <AlertCard
                note={note}
                newOnEntry={newOnEntry.get(note.id) === note.createdAt}
                onOpenExpert={openNote}
              />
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
      {mounted && expertNote
        ? createPortal(<ExpertNoteDialog note={expertNote} onClose={closeNote} />, document.body)
        : null}
    </div>
  );
}
