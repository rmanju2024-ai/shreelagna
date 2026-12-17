"use client";

import { useState } from "react";
import Link from "next/link";
import { PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { HeldMark } from "@/app/browse/profile-contact-panel";


export function VideoThumb({ src }: { src: string }) {
  return (
    <video
      src={src}
      muted
      playsInline
      preload="metadata"
      onLoadedData={(event) => {
        const el = event.currentTarget;
        if (el.currentTime > 0.05) return;
        const mark = Number.isFinite(el.duration) && el.duration > 0 ? Math.min(0.8, el.duration * 0.2) : 0.4;
        try {
          el.currentTime = mark;
        } catch {
          /* The first frame stays if the browser refuses a seek. */
        }
      }}
    />
  );
}

export type KundaliMatch = {
  total: number;
  max: number;
  label?: string;
  summary?: string;
  parts: { k: string; score: number; max: number; note?: string }[];
};

export type DetailGroup = {
  icon: string;
  title: string;
  wide?: boolean;
  lead?: { text: string; caption: string };
  lines?: string[];
  items?: { k: string; v: string; lock?: boolean }[];
  note?: string | null;
  /** Match breakdown — shown inside the Kundali tile behind an expander. */
  match?: KundaliMatch | null;
};
export type HopeItem = { k: string; v: string; fit?: boolean | null; lock?: boolean };

export const FACT_ICON: Record<string, string> = {
  "Mother tongue": "🗣",
  "Languages known": "💬",
  "Marital status": "💍",
  Diet: "🍃",
  "Blood group": "🩸",
  Disability: "♿",
  Health: "❤",
  Hobbies: "♫",
  "Sub-community": "◎",
  Gothra: "ॐ",
  Kuladevata: "🪔",
  "Living arrangement": "⌂",
  "Residency status": "🌐",
  "Pin code": "📍",
  Height: "↕",
  "Open to relocating": "→",
  "Grew up": "⌂",
  Introduction: "✎",
  Education: "🎓",
  Work: "💼",
  Family: "⌂",
  Parents: "👫",
  "Brothers and sisters": "✦",
  "Family note": "✎",
  "Birth details": "☽",
  "Employed in": "🏢",
  Income: "₹",
  "Wish to settle in abroad": "✈",
  Ambition: "★",
  "Living standard": "⌂",
  "Family living standard": "⌂",
  Rashi: "☽",
  Lagna: "☉",
  Nakshatra: "✦",
  "Nakshatra pada": "✧",
  Gana: "☯",
  Yoni: "❀",
  Mangalik: "🔥",
};

export function RichLine({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p>
      {parts.map((part, i) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={i} className="pv-mark">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}

export function CoupleMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 18" aria-hidden>
      <circle cx="7.2" cy="5.2" r="2.35" fill="currentColor" />
      <path d="M3.2 16.2 C3.2 11.8 5 9.6 7.2 9.6 C9.4 9.6 11.2 11.8 11.2 16.2 Z" fill="currentColor" />
      <circle cx="16.8" cy="5.2" r="2.35" fill="currentColor" />
      <path d="M12.8 16.2 C12.8 11.8 14.6 9.6 16.8 9.6 C19 9.6 20.8 11.8 20.8 16.2 Z" fill="currentColor" />
      <path
        d="M12 7.1 C12 5.7 13.15 5.15 13.85 5.85 C14.55 5.15 15.7 5.7 15.7 7.1 C15.7 8.55 13.85 10.15 12 11.1 C10.15 10.15 8.3 8.55 8.3 7.1 C8.3 5.7 9.45 5.15 10.15 5.85 C10.85 5.15 12 5.7 12 7.1 Z"
        fill="#fb7185"
      />
    </svg>
  );
}

export function KundaliMatchFold({ match, masked }: { match: KundaliMatch; masked?: boolean }) {
  const [open, setOpen] = useState(false);
  if (masked) return null;
  const score = `${match.total}/${match.max}${match.label ? ` · ${match.label}` : ""}`;
  return (
    <div className={`pv-kundali-fold${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="pv-kundali-toggle"
        aria-expanded={open}
        aria-controls="pv-kundali-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <span>Match {score}</span>
        <span className="pv-kundali-caret" aria-hidden="true">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open ? (
        <div id="pv-kundali-panel" className="pv-kundali-panel">
          {match.summary ? <p className="pv-kundali-summary">{match.summary}</p> : null}
          <div className="pv-kundali-parts">
            {match.parts.map((part) => (
              <article key={part.k} className="pv-kundali-part">
                <header>
                  <strong>{part.k}</strong>
                  <b>
                    {part.score}/{part.max}
                  </b>
                </header>
                {part.note ? <p>{part.note}</p> : null}
              </article>
            ))}
          </div>
          <p className="pv-kundali-footnote">
            Guidance only — confirm important matches with your family astrologer.
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function DetailTiles({
  groups,
  mask = false,
  holdTip,
}: {
  groups: DetailGroup[];
  mask?: boolean;
  holdTip: string;
}) {
  return (
    <div className="pv-grid">
      {groups.map((group) => (
        <article key={group.title} className={`pv-tile${group.wide ? " is-wide" : ""}`}>
          <h2>
            <i>{group.icon}</i>
            {group.title}
            {group.match && !mask ? (
              <em className="pv-kundali-head-score">
                {group.match.total}/{group.match.max}
                {group.match.label ? ` · ${group.match.label}` : ""}
              </em>
            ) : null}
          </h2>
          {group.match ? <KundaliMatchFold match={group.match} masked={mask} /> : null}
          {group.lead ? (
            <p className="pv-lead">
              {mask ? <HeldMark tip={holdTip} /> : <strong>{group.lead.text}</strong>}
              <span>{group.lead.caption}</span>
            </p>
          ) : null}
          {group.lines?.length ? (
            <div className="pv-lines">
              {mask ? <HeldMark tip={holdTip} /> : group.lines.map((text) => <RichLine key={text} text={text} />)}
            </div>
          ) : null}
          {group.items?.length ? (
            <ul>
              {group.items.map((item) => (
                <li key={item.k}>
                  <b className="pv-fact-ico" aria-hidden>
                    {FACT_ICON[item.k] ?? "•"}
                  </b>
                  <span>{item.k}</span>
                  {mask || item.lock ? <HeldMark tip={holdTip} /> : <strong>{item.v}</strong>}
                </li>
              ))}
            </ul>
          ) : null}
          {group.note ? (mask ? <HeldMark tip={holdTip} /> : <p className="pv-note">{group.note}</p>) : null}
        </article>
      ))}
    </div>
  );
}

export function PlanLock({
  on,
  href,
  cta,
  children,
  message,
}: {
  on: boolean;
  href: string;
  cta: string;
  message: string;
  children: React.ReactNode;
}) {
  if (!on) return children;
  return (
    <div className="pv-lock">
      <div className="pv-lock-body">{children}</div>
      <div className="pv-lock-veil">
        <p>{message}</p>
        <Link href={href}>{cta}</Link>
      </div>
    </div>
  );
}

export function ListingStatus({ status, needMobile }: { status?: string | null; needMobile?: boolean }) {
  const key = status || "draft";
  const copy: Record<string, { title: string; line: string }> = {
    draft: { title: "Draft", line: "Still with you. Finish the must-haves and it goes to staff." },
    pending_review: { title: "Under review", line: "" },
    active: needMobile
      ? { title: "Live", line: "Mobile is not verified. View only. Interest and chat stay closed." }
      : { title: "Live profile", line: "" },
    hidden: { title: "Paused", line: "Hidden from Discover until you list it again." },
    on_hold: { title: "On hold", line: PROFILE_FINISH_LINE },
    married: { title: "Marriage fixed", line: "Matching is closed. Profile stays on your account." },
    banned: { title: "Closed", line: "Staff closed this profile." },
  };
  const item = copy[key] ?? { title: "Profile", line: "Status is on file with staff." };
  return (
    <p className={`pv-listing is-${key}`}>
      <strong>{item.title}</strong>
      {item.line ? <span>{item.line}</span> : null}
    </p>
  );
}

export function ReadyBanner({
  needComplete,
  needPlan,
  planLapsed = false,
  targetAwaitingReview,
  pct,
  pending,
  finishHref,
}: {
  needComplete: boolean;
  needPlan: boolean;
  planLapsed?: boolean;
  targetAwaitingReview?: boolean;
  pct: number;
  pending: number;
  finishHref: string;
}) {
  if (targetAwaitingReview && !needComplete && !needPlan) {
    return (
      <aside className="pv-ready-banner is-review" role="status">
        <p className="pv-ready-kicker">Under review</p>
        <p>New photos are being checked.</p>
      </aside>
    );
  }
  const left = Math.max(0, pending);
  const both = needComplete && needPlan;
  const kicker = both
    ? "Finish profile and get a plan"
    : needComplete
      ? "Finish your profile to see more"
      : planLapsed
        ? "Your plan has ended"
        : "Get a plan to see more";
  const title = both
    ? "Finish your profile and get a plan to see full details and contact."
    : needComplete
      ? "Finish your profile to see full details and contact."
      : planLapsed
        ? "Renew your plan to send interest, chat and see full details."
        : "Get a plan to see full details, photos and contact.";
  const body = both
    ? `Your profile is ${pct}% done and you have no plan yet.`
    : needComplete
      ? pct > 0
        ? `Your profile is ${pct}% done. ${left === 0 ? "Almost done." : `${left} required ${left === 1 ? "detail is" : "details are"} left.`}`
        : "Finish your own profile first."
      : planLapsed
        ? "Interest, chat and contact stay closed until you renew."
        : "A plan opens details, photos, video, voice and contact.";
  return (
    <aside className="pv-ready-banner" role="status">
      <p className="pv-ready-kicker">{kicker}</p>
      <h2>{title}</h2>
      <p>{body}</p>
      <div className="pv-ready-actions">
        {needComplete ? <Link href={finishHref}>Finish my profile</Link> : null}
        {needPlan ? (
          <Link href="/app/plans" className={needComplete ? "is-soft" : undefined}>
            {planLapsed ? "Renew plan" : "See plans"}
          </Link>
        ) : null}
      </div>
    </aside>
  );
}
