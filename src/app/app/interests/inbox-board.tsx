"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal, useFormStatus } from "react-dom";
import { DISCOVER_ROW_WINDOW, discoverRowStart } from "@/lib/ui/row-window";
import { respondInterest } from "@/app/app/match/actions";
import { DECLINE_REASON_MAX } from "@/lib/match/interest-status";
import { SECTIONS, type SectionId } from "@/lib/match/likes-sections";
import { pageCount, pageItems, PROFILE_PAGE_SIZE } from "@/lib/match/inbox-card";
import { PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { marriageFixedAccessCopy } from "@/lib/profile/visibility";
import { btnGhost, btnPrimary } from "@/lib/ui/classes";
import { withProfileFrom } from "@/lib/ui/dismiss";

function deskHref(base: string, extra: Record<string, string | undefined>) {
  const q = new URLSearchParams(base.split("?")[1] ?? "");
  for (const [key, value] of Object.entries(extra)) {
    if (value) q.set(key, value);
    else q.delete(key);
  }
  return `${base.split("?")[0]}?${q.toString()}`;
}

function isClosedHistory(note: { status?: string }) {
  const status = (note.status ?? "").toLowerCase();
  return status === "deleted" || status === "declined" || status === "expired";
}

function profileHref(
  note: { href?: string; profileId?: string; status?: string },
  from: "likes" | "desk" = "likes",
  deskBaseHref?: string,
): string | undefined {
  if (isClosedHistory(note)) return undefined;
  if (deskBaseHref && note.profileId) {
    return deskHref(deskBaseHref, { peek: "profile", view: note.profileId, tab: "likes", thread: undefined });
  }
  const href = note.href ?? (note.profileId ? `/browse/${note.profileId}` : undefined);
  if (!href) return undefined;
  if (from === "desk") {
    const join = href.includes("?") ? "&" : "?";
    return `${href}${join}from=desk`;
  }
  return withProfileFrom(href, "likes");
}

export type InboxNote = {
  id: string;
  name: string;
  when: string;
  whenLabel?: string;
  profileId?: string;
  profileInReview?: boolean;
  href?: string;
  status?: string;
  photoUrl?: string | null;
  photoUrls?: string[] | null;
  photoHidden?: boolean;
  lastOnline?: string | null;
  age?: string | null;
  height?: string | null;
  religion?: string | null;
  community?: string | null;
  city?: string | null;
  state?: string | null;
  education?: string | null;
  occupation?: string | null;
  reason?: string | null;
};

export type InboxView = InboxNote;

export const LIKES_PREVIEW_LIMIT = 5;

export function InboxBoard({
  received,
  sent,
  accepted,
  history,
  viewed = [],
  visited = [],
  only,
  readOnly = false,
  holdLocked = false,
  marriageLocked = false,
  holdProfileHref = "/app",
  viewAllHref,
  openFrom = "likes",
  deskBaseHref,
}: {
  only?: SectionId;
  readOnly?: boolean;
  holdLocked?: boolean;
  marriageLocked?: boolean;
  holdProfileHref?: string;
  viewAllHref?: (section: SectionId) => string;
  openFrom?: "likes" | "desk";
  deskBaseHref?: string;
  received: InboxNote[];
  sent: InboxNote[];
  accepted: InboxNote[];
  history: InboxNote[];
  viewed?: InboxView[];
  visited?: InboxView[];
}) {
  const [lockKind, setLockKind] = useState<"hold" | "married" | null>(null);
  const responseLocked = marriageLocked || holdLocked;
  const notes: Record<SectionId, InboxNote[]> = { received, sent, accepted, history, viewed, visited };
  const actions: Partial<Record<SectionId, (note: InboxNote) => ReactNode>> = readOnly
    ? {}
    : {
    received: (note) => note.profileInReview ? <p className="sx-note">You can respond once this profile is live again.</p> : (
      <ResponseForms
        interestId={note.id}
        section={only === "received" ? "received" : "board"}
        responseLocked={responseLocked}
        onLocked={() => setLockKind(marriageLocked ? "married" : "hold")}
      />
    ),
    accepted: (note) => note.profileInReview ? <p className="sx-note">Chat will be available when this profile is live again.</p> : (
      <Link
        href={note.profileId ? `/app/chat?with=${note.profileId}` : "/app/chat"}
        className={`${btnPrimary} inbox-chat-btn`}
      >
        Open chat
      </Link>
    ),
  };

  if (only) {
    const section = SECTIONS.find((item) => item.id === only);
    if (section) {
      const sectionHref = (id: SectionId) => {
        if (deskBaseHref) {
          return deskHref(deskBaseHref, { peek: "inbox", tab: "likes", section: id, thread: undefined });
        }
        if (viewAllHref) return viewAllHref(id);
        return `/app/interests/all?s=${id}`;
      };
      const count = notes[only].length;
      return (
        <>
          <section className="sx-discover-tabs inbox-modern" aria-label="Interest categories">
            <div className="sx-discover-stick">
              <div className="sx-discover-toolbar">
                <div className="sx-tabs is-3d" role="tablist" aria-label="Interest categories">
                  {SECTIONS.map((item) => {
                    const selected = item.id === only;
                    const tabCount = notes[item.id].length;
                    const countLabel = ` · ${tabCount} ${tabCount === 1 ? "profile" : "profiles"}`;
                    return (
                      <Link
                        key={item.id}
                        role="tab"
                        id={`interests-tab-${item.id}`}
                        href={sectionHref(item.id)}
                        prefetch={false}
                        scroll={false}
                        aria-selected={selected}
                        aria-controls={`interests-panel-${item.id}`}
                        aria-label={`${item.label}${countLabel}. ${item.meaning}`}
                        title={item.meaning}
                        tabIndex={selected ? 0 : -1}
                        className={`sx-tab is-3d is-${item.id}${selected ? " is-on" : ""}`}
                        data-tone={item.id}
                      >
                        <span className="sx-tab-glow" aria-hidden />
                        <span className="sx-tab-copy">
                          <b>{item.label}</b>
                          <small className="sx-tab-hint">{item.meaning}</small>
                        </span>
                        <em>{tabCount}</em>
                      </Link>
                    );
                  })}
                </div>
              </div>
              <header className={`sx-discover-context is-${only}`} data-tone={only}>
                <div className="sx-discover-context-copy">
                  <h2 id={`interests-context-${only}`}>{section.label}</h2>
                  <p>
                    {section.meaning}
                    {" · "}
                    {count} {count === 1 ? "profile" : "profiles"}
                  </p>
                </div>
              </header>
            </div>
            <div
              className="sx-discover-panel"
              role="tabpanel"
              id={`interests-panel-${only}`}
              aria-labelledby={`interests-tab-${only}`}
            >
              <article className="sx-board">
                <NoteList key={only} empty={section.empty} notes={notes[only]} actions={actions[only]} openFrom={openFrom} deskBaseHref={deskBaseHref} />
              </article>
            </div>
          </section>
          <LockDialog kind={lockKind} href={holdProfileHref} onClose={() => setLockKind(null)} />
        </>
      );
    }
  }

  const lane = (ids: SectionId[]) => {
    const rows = ids.map((id) => SECTIONS.find((item) => item.id === id)).filter((item) => item != null);
    return [...rows.filter((item) => notes[item.id].length > 0), ...rows.filter((item) => notes[item.id].length === 0)];
  };
  const lanes = [
    { id: "notice", sections: lane(["viewed", "visited", "history"]) },
    { id: "interest", sections: lane(["received", "sent", "accepted"]) },
  ];

  return (
    <>
    <article className="sx-feed inbox-modern is-board">
      {lanes.map((column) => (
        <div key={column.id} className={`inbox-lane is-${column.id}`}>
          {column.sections.map((section) => (
            <LikesSection
              key={section.id}
              section={section}
              notes={notes[section.id]}
              actions={actions[section.id]}
              viewAllHref={viewAllHref}
              openFrom={openFrom}
              deskBaseHref={deskBaseHref}
            />
          ))}
        </div>
      ))}
    </article>
    <LockDialog kind={lockKind} href={holdProfileHref} onClose={() => setLockKind(null)} />
    </>
  );
}

function LockDialog({
  kind,
  href,
  onClose,
}: {
  kind: "hold" | "married" | null;
  href: string;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const marriedCopy = marriageFixedAccessCopy();
  useEffect(() => {
    if (!kind) return;
    const previous = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [kind]);
  if (!kind) return null;
  const title = kind === "married" ? marriedCopy.title : "Your profile is on hold";
  const body = kind === "married" ? marriedCopy.interests : PROFILE_FINISH_LINE;
  return createPortal(
    <div
      className="hold-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hold-dialog-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="hold-dialog-card">
        <button ref={closeButton} type="button" className="hold-dialog-x" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        </button>
        <p className="hold-dialog-kicker">Profile status</p>
        <h2 id="hold-dialog-title">{title}</h2>
        <p>{body}</p>
        <Link href={href} className={`${btnPrimary} hold-dialog-go`}>Open profile</Link>
      </div>
    </div>,
    document.body,
  );
}

function LikesSection({
  section,
  notes,
  actions,
  viewAllHref,
  openFrom = "likes",
  deskBaseHref,
}: {
  section: (typeof SECTIONS)[number];
  notes: InboxNote[];
  actions?: (note: InboxNote) => ReactNode;
  viewAllHref?: (section: SectionId) => string;
  openFrom?: "likes" | "desk";
  deskBaseHref?: string;
}) {
  const [start, setStart] = useState(0);
  const count = notes.length;
  const windowSize = Math.min(DISCOVER_ROW_WINDOW, Math.max(count, 1));
  const current = discoverRowStart(start, 0, count, windowSize);
  if (current !== start) setStart(current);
  const shown = notes.slice(current, current + windowSize);
  const canPrev = current > 0;
  const canNext = current + windowSize < count;
  const move = (delta: number) => setStart((current) => discoverRowStart(current, delta, count, windowSize));
  const id = `likes-${section.id}`;
  return (
    <section className="sx-feed-row" aria-labelledby={id}>
      <header className="sx-feed-head">
          <div className={`sx-3d-banner is-${section.id}`}>
          <span className="sx-star is-a" aria-hidden>✦</span>
          <span className="sx-star is-b" aria-hidden>✧</span>
          <span className="sx-star is-c" aria-hidden>✦</span>
          <div className="sx-3d-copy">
            <h2 id={id}>{section.label}</h2>
            <p>{section.meaning}</p>
          </div>
          <small>{count} {count === 1 ? "profile" : "profiles"}</small>
        </div>
      </header>
      {count ? (
        <div className="sx-row-shell">
          <div className="sx-row-nav">
            {count > windowSize ? (
              <button
                type="button"
                className="sx-row-arrow is-left"
                aria-label={`Show previous ${section.label} profiles`}
                disabled={!canPrev}
                onClick={() => move(-1)}
              >
                ‹
              </button>
            ) : null}
          </div>
          <div className="sx-row-clip">
            <ul className="sx-row" data-start={String(current)}>
              {shown.map((note) => (
                <PreviewCard key={note.id} note={note} actions={actions} openFrom={openFrom} deskBaseHref={deskBaseHref} />
              ))}
            </ul>
          </div>
          <div className="sx-row-nav">
            {count > windowSize ? (
              <button
                type="button"
                className="sx-row-arrow is-right"
                aria-label={`Show more ${section.label} profiles`}
                disabled={!canNext}
                onClick={() => move(1)}
              >
                ›
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="sx-empty is-compact">
          <h3>{section.empty}</h3>
        </div>
      )}
      <div className="sx-view-all-center">
        {count > LIKES_PREVIEW_LIMIT ? (
          <Link
            className="sx-view-all"
            prefetch={false}
            scroll={false}
            href={
              deskBaseHref
                ? deskHref(deskBaseHref, { peek: "inbox", tab: "likes", section: section.id, thread: undefined })
                : viewAllHref
                  ? viewAllHref(section.id)
                  : `/app/interests/all?s=${section.id}`
            }
          >
            View all {count} profiles <span aria-hidden>→</span>
          </Link>
        ) : (
          <span className="sx-view-all-slot" aria-hidden />
        )}
      </div>
    </section>
  );
}

function PreviewCard({
  note,
  actions,
  openFrom = "likes",
  deskBaseHref,
}: {
  note: InboxNote;
  actions?: (note: InboxNote) => ReactNode;
  openFrom?: "likes" | "desk";
  deskBaseHref?: string;
}) {
  const router = useRouter();
  const href = profileHref(note, openFrom, deskBaseHref);
  return (
    <li
      className={`sx-card inbox-card inbox-profile${isClosedHistory(note) ? " is-closed" : ""}${href ? " is-openable" : ""}`}
      onClick={(event) => {
        if (!href || (event.target as HTMLElement).closest(".inbox-actions, a.inbox-open")) return;
        router.push(href);
      }}
    >
      <CardFace note={note} actions={actions ? actions(note) : null} openFrom={openFrom} deskBaseHref={deskBaseHref} />
    </li>
  );
}

function ResponseForms({
  interestId,
  section,
  responseLocked,
  onLocked,
}: {
  interestId: string;
  section: "board" | "received";
  responseLocked: boolean;
  onLocked: () => void;
}) {
  const [open, setOpen] = useState(false);
  const reason = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (open) reason.current?.focus();
  }, [open]);

  function checkLock(event: FormEvent<HTMLFormElement>) {
    if (!responseLocked) return;
    event.preventDefault();
    onLocked();
  }

  return (
    <>
      <form action={respondInterest} onSubmit={checkLock}>
        <input type="hidden" name="interest_id" value={interestId} />
        <input type="hidden" name="decision" value="accepted" />
        <input type="hidden" name="inbox_section" value={section} />
        <ResponseButton label="Accept" pendingLabel="Accepting…" className={btnPrimary} />
      </form>
      {open ? (
        <form action={respondInterest} className="inbox-decline" onSubmit={checkLock}>
          <input type="hidden" name="interest_id" value={interestId} />
          <input type="hidden" name="decision" value="declined" />
          <input type="hidden" name="inbox_section" value={section} />
          <textarea
            ref={reason}
            name="reason"
            aria-label="Optional reason for them"
            maxLength={DECLINE_REASON_MAX}
            rows={2}
            placeholder="Optional reason for them"
          />
          <div className="inbox-decline-actions">
            <ResponseButton label="Confirm decline" pendingLabel="Declining…" className={btnGhost} />
            <ResponseCancel onClick={() => setOpen(false)} />
          </div>
        </form>
      ) : (
        <button type="button" className={btnGhost} onClick={() => (responseLocked ? onLocked() : setOpen(true))}>
          Decline
        </button>
      )}
    </>
  );
}

function ResponseButton({ label, pendingLabel, className }: { label: string; pendingLabel: string; className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" className={className} disabled={pending}>{pending ? pendingLabel : label}</button>;
}

function ResponseCancel({ onClick }: { onClick: () => void }) {
  const { pending } = useFormStatus();
  return <button type="button" className={btnGhost} onClick={onClick} disabled={pending}>Cancel</button>;
}

function CardFace({
  note,
  actions,
  openFrom = "likes",
  deskBaseHref,
}: {
  note: InboxNote;
  actions?: ReactNode;
  openFrom?: "likes" | "desk";
  deskBaseHref?: string;
}) {
  const href = profileHref(note, openFrom, deskBaseHref);
  const facts = [note.age, note.height].filter(Boolean).join(" · ");
  const place = [note.city, note.state].filter(Boolean).join(", ");
  const tags = [[note.religion, note.community].filter(Boolean).join(" · "), note.education ?? "", note.occupation ?? ""].filter(Boolean);
  const album = note.photoHidden ? [] : [...new Set((note.photoUrls?.length ? note.photoUrls : note.photoUrl ? [note.photoUrl] : []).filter(Boolean))];
  const [shot, setShot] = useState(0);
  useEffect(() => {
    if (album.length < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setShot((current) => (current + 1) % album.length), 10_000);
    return () => window.clearInterval(timer);
  }, [album.length]);
  const activeShot = album.length ? shot % album.length : 0;
  const shown = album[activeShot];
  const closed = isClosedHistory(note);
  const memberHistory = closed && openFrom === "likes" && !deskBaseHref;
  const event = [memberHistory ? note.status : note.whenLabel, note.when].filter(Boolean).join(" · ");
  const inner = (
    <>
      {album.length ? (
        <span className="sx-photo-album">
          {album.map((src) =>
            deskBaseHref ? (
              // Staff peek: next/image host checks can crash the desk route.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={src}
                src={src}
                alt=""
                className={src === shown ? "is-on" : undefined}
                style={{ objectFit: "cover", width: "100%", height: "100%", position: "absolute", inset: 0 }}
              />
            ) : (
              <Image
                key={src}
                src={src}
                alt=""
                fill
                sizes="(max-width: 640px) 50vw, 264px"
                quality={65}
                className={src === shown ? "is-on" : undefined}
                style={{ objectFit: "cover" }}
              />
            ),
          )}
        </span>
      ) : note.photoHidden ? (
        <span className="sx-photo-held"><i aria-hidden>✦</i>Profile photo is kept hidden</span>
      ) : (
        <span className="sx-initial" aria-hidden>{(note.name || "?").slice(0, 1)}</span>
      )}
      {note.status && !closed ? <b className="sx-badge">{note.status}</b> : null}
      {album.length > 1 ? (
        <span className="sx-photo-dots" aria-hidden>
          {album.map((src, i) => (
            <i key={src} className={i === activeShot ? "is-on" : undefined} />
          ))}
        </span>
      ) : null}
      <div className="sx-photo-copy">
        <h3>{note.name}</h3>
        {facts ? <p>{facts}</p> : null}
      </div>
    </>
  );
  return (
    <div className={`sx-card-link inbox-card-face${closed ? " is-closed" : ""}`}>
      {href ? (
        <a href={href} className="sx-photo inbox-photo inbox-open" aria-label={note.name}>
          {inner}
        </a>
      ) : (
        <div className="sx-photo inbox-photo">{inner}</div>
      )}
      <div className="sx-body">
        <div className="sx-card-identity">
          <h3 className="sx-card-name">{note.name}</h3>
          {facts ? <p className="sx-card-facts">{facts}</p> : null}
        </div>
        {place ? <p className="sx-place">{place}</p> : null}
        {tags.length ? (
          <ul className="sx-tags">
            {tags.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        {closed && !memberHistory ? (
          <p className="sx-interest-tip">
            {[note.status, note.when, note.reason].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {event ? <p className="sx-event">{event}</p> : null}
        {note.reason && (!closed || memberHistory) ? <p className="inbox-reason">{note.reason}</p> : null}
        {actions ? <div className="inbox-actions sx-actions">{actions}</div> : null}
      </div>
    </div>
  );
}

function NoteList({
  notes,
  empty,
  actions,
  openFrom = "likes",
  deskBaseHref,
}: {
  notes: InboxNote[];
  empty: string;
  actions?: (note: InboxNote) => ReactNode;
  openFrom?: "likes" | "desk";
  deskBaseHref?: string;
}) {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const pages = pageCount(notes.length);
  const current = Math.min(page, pages);
  if (current !== page) setPage(current);
  if (!notes.length) return <p className="inbox-empty">{empty}</p>;
  const shown = pageItems(notes, current);

  function openProfile(event: MouseEvent, href?: string) {
    if (!href) return;
    const target = event.target as HTMLElement;
    if (target.closest(".inbox-actions, a.inbox-open")) return;
    router.push(href);
  }

  return (
    <div>
      <ul className="sx-grid is-results-list inbox-list">
        {shown.map((note) => {
          const href = profileHref(note, openFrom, deskBaseHref);
          return (
          <li
            key={note.id}
            className={`sx-card inbox-card inbox-profile${isClosedHistory(note) ? " is-closed" : ""}${href ? " is-openable" : ""}`}
            onClick={(event) => openProfile(event, href)}
          >
            <CardFace note={note} actions={actions ? actions(note) : null} openFrom={openFrom} deskBaseHref={deskBaseHref} />
          </li>
          );
        })}
      </ul>
      {pages > 1 ? (
        <nav className="sx-pager" aria-label="Profile pages">
          <button type="button" className={btnGhost} disabled={current <= 1} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <p aria-live="polite">
            Page {current} of {pages}
            <span className="inbox-pager-size"> · {PROFILE_PAGE_SIZE} per page</span>
          </p>
          <button type="button" className={btnGhost} disabled={current >= pages} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </nav>
      ) : null}
    </div>
  );
}
