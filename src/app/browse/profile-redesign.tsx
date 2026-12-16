"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import Link from "next/link";
import { HardNavLink } from "@/components/hard-nav-link";
import { revealContact, saveShortlist } from "@/app/app/profiles/actions";
import { SafetyProfileControl } from "@/app/app/safety/safety-profile-control";
import { BirdDock, type PeekChatNote } from "@/app/browse/bird-dock";
import { CompletenessMeter } from "@/app/app/profiles/completeness-meter";
import { MobileOtpField } from "@/app/app/profiles/mobile-otp-field";
import { KindMark } from "@/components/kind-mark";
import { LiveRefresh } from "@/components/live-refresh";
import { ownerGateLine, PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { isPeerBlocked, mergePeerThread, readPeerThread } from "@/lib/match/peer-live";
import { visibleVerificationMarks } from "@/lib/verification/marks";
import { profileHoldReason } from "@/lib/profile/hold-reason";
import { otherProfileLocked } from "@/lib/profile/view-gate";
import { BackLink } from "@/components/back-link";
import { MediaMark } from "@/app/app/profiles/media-mark";
import { VideoPlayer, VoicePlayer } from "@/app/app/profiles/media-studio";
import { watermarkLine } from "@/lib/brand";
import { btnClose } from "@/lib/ui/classes";
import { ProfileSwipe } from "@/app/browse/profile-swipe";

function VideoThumb({ src }: { src: string }) {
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
import type { CompletenessItem } from "@/lib/profile/completeness";
import type { InterestThread } from "@/lib/match/interest-status";
import { emitQuotaSoft } from "@/components/quota-soft-toast";
import { buildQuotaSoftNotice } from "@/lib/membership/quota-notice";
import { DAILY_LIMIT_MESSAGE, DAILY_NEW_FAMILY_CAP } from "@/lib/membership/quota";

type KundaliMatch = {
  total: number;
  max: number;
  label?: string;
  summary?: string;
  parts: { k: string; score: number; max: number; note?: string }[];
};

type DetailGroup = {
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
type HopeItem = { k: string; v: string; fit?: boolean | null; lock?: boolean };

const FACT_ICON: Record<string, string> = {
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

export type ProfileData = {
  id: string;
  name: string;
  surname?: string;
  creator: { label: string; familyManaged: boolean };
  age: number | null;
  place: string;
  lastSeen: string | null;
  photos: Array<{ storage_path: string }>;
  photoUrl: string | null;
  photoUrls?: string[];
  photoHeld?: boolean;
  photoNote?: string | null;
  videoHeld?: boolean;
  videoUrls?: string[];
  voiceUrls?: string[];
  memberCode?: string;
  profileType?: string | null;
  house?: "staff" | "admin";
  about?: string | null;
  familyAbout?: string | null;
  details?: DetailGroup[];
  matches?: string[];
  hope?: HopeItem[];
  fitScore?: { hit: number; total: number } | null;
  kundali?: {
    total?: number;
    max?: number;
    label?: string;
    summary?: string;
    parts?: { k: string; score: number; max: number; note?: string }[];
  } | null;
  kundaliHeld?: boolean;
  kundaliUnavailable?: boolean;
  kundaliUnavailableLabel?: string | null;
  shortlisted: boolean;
  own: boolean;
  listingStatus?: string | null;
  preview?: boolean;
  editHref?: string;
  user: unknown;
  interestId: string | null;
  thread: InterestThread;
  outcome?: "declined" | "expired" | "deleted" | null;
  outcomeNote?: string | null;
  canSend: boolean;
  needPlan: boolean;
  planLapsed?: boolean;
  needQuota: boolean;
  needMobile?: boolean;
  needDaily?: boolean;
  awaitingReview?: boolean;
  targetAwaitingReview?: boolean;
  needComplete?: boolean;
  viewerReadyPct?: number;
  pendingEssentials?: number;
  quotaLeft: number | null;
  quotaUsed?: number;
  quotaLimit?: number | null;
  dailyLeft?: number | null;
  daysLeft?: number;
  accessKind?: import("@/lib/membership/access").MembershipKind;
  contact?: {
    revealed: boolean;
    mobile: string;
    email: string;
    locked: boolean;
    accepted: boolean;
    needPlan: boolean;
    needInterest?: boolean;
    received?: boolean;
    needAccept?: boolean;
    counted: boolean;
    self?: boolean;
    canReveal: boolean;
    used: number;
    left: number | null;
    limit: number | null;
    needComplete?: boolean;
    awaitingReview?: boolean;
  };
  chat?: {
    myProfileId: string | null;
    threadId: string | null;
    notes: PeekChatNote[];
    live: boolean;
    name: string;
    photo: string | null;
    seen: string | null;
  };
  finishHref: string;
  readiness?: {
    mandatoryPct: number;
    overallPct: number;
    mandatoryFilled: number;
    mandatoryTotal: number;
    overallFilled: number;
    overallTotal: number;
    pendingMandatory: CompletenessItem[];
    pendingRecommended: CompletenessItem[];
    withHouse?: CompletenessItem[];
  } | null;
  verify?: Array<{ id: string; label: string; on: boolean }>;
  mobileConfirmed?: boolean;
  mobileNumber?: string;
  closeHref?: string;
  closeLabel?: string;
};

function RichLine({ text }: { text: string }) {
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

function CoupleMark({ className }: { className?: string }) {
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

function ContactPanel({
  profileId,
  contact,
}: {
  profileId: string;
  contact: NonNullable<ProfileData["contact"]>;
}) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [shown, setShown] = useState<{ mobile: string; email: string } | null>(null);
  const [quota, setQuota] = useState({ used: contact.used, left: contact.left, limit: contact.limit });

  function onConfirm() {
    setAsk(false);
    setBusy(true);
    setFail(null);
    setShown(null);
    void revealContact(profileId).then((res) => {
      setBusy(false);
      if (!res.ok) {
        setShown(null);
        setAsk(true);
        setFail(
          res.error === "mobile"
            ? "Verify your mobile before contact can be shown."
            : res.error === "incomplete"
            ? "Fill every required detail on your biodata first."
            : res.error === "daily"
              ? DAILY_LIMIT_MESSAGE
              : res.error === "quota"
                ? "This plan’s profile limit is used. Request Five more on Plans."
                : res.error === "review"
                  ? "Contact opens when live."
                : res.error === "contact_private"
                  ? "Mobile and email are kept private on this profile."
                : res.error === "need_interest"
                  ? "Send interest first. Then contact can be shown."
                : res.error === "need_accept"
                  ? "Contact opens after this profile accepts your interest."
                : "Could not show contact just now. Try again.",
        );
        return;
      }
      setShown({ mobile: res.mobile || "Not on file", email: res.email || "Not on file" });
      if (res.limit != null) setQuota({ used: res.used ?? quota.used, left: res.left ?? quota.left, limit: res.limit });
      emitQuotaSoft(
        buildQuotaSoftNotice(
          { kind: "welcome", live: true, daysLeft: 0 },
          {
            limit: res.limit ?? quota.limit,
            used: res.used ?? quota.used,
            left: res.left ?? quota.left,
            canSend: (res.left ?? 1) > 0,
            touchedIds: [],
            dailyLimit: DAILY_NEW_FAMILY_CAP,
            dailyUsed: 0,
            dailyLeft: res.dailyLeft ?? null,
          },
          res.error === "daily" || res.error === "quota" ? res.error : "send",
        ),
      );
    }).catch(() => {
      setBusy(false);
      setShown(null);
      setAsk(true);
      setFail("Could not show contact just now. Try again.");
    });
  }

  return (
    <section className="pv-contact">
      <p className="pv-contact-title">
        <span className="pv-ico" aria-hidden>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 4h4l2 4-2 1a12 12 0 0 0 5 5l1-2 4 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
          </svg>
        </span>
        {contact.self ? "Your mobile & email" : "Mobile & email"}
      </p>
      {contact.self || contact.locked || contact.needComplete || contact.needPlan || shown ? null : (
        <p className="pv-contact-quota">
          {contact.counted
            ? "Hidden until you choose to view."
            : "Hidden until you view it. The first view uses one profile on your plan."}
        </p>
      )}
      {shown ? (
        <>
          <ul>
            <li>
              <span>Mobile</span>
              <strong>{shown.mobile || "Not on file"}</strong>
            </li>
            <li>
              <span>Email</span>
              <strong>{shown.email || "Not on file"}</strong>
            </li>
          </ul>
        </>
      ) : contact.locked ? (
        <p className="pv-contact-note">Mobile and email are kept private on this profile.</p>
      ) : contact.needComplete && contact.needPlan ? (
        <ul>
          <li><span>Mobile</span><HeldMark tip="Finish your must-have profile details and keep a live plan to see contact." /></li>
          <li><span>Email</span><HeldMark tip="Finish your must-have profile details and keep a live plan to see contact." /></li>
        </ul>
      ) : contact.needComplete ? (
        <p className="pv-contact-note">
          {PROFILE_FINISH_LINE} <Link href="/app/account">Finish now</Link>
        </p>
      ) : contact.needPlan ? (
        <ul>
          <li><span>Mobile</span><HeldMark tip="A live plan unlocks contact." /></li>
          <li><span>Email</span><HeldMark tip="A live plan unlocks contact." /></li>
        </ul>
      ) : contact.needInterest ? (
        <p className="pv-contact-note">
          {contact.received
            ? "They already sent interest. Their mobile and email stay hidden until you accept."
            : "Send interest first. Mobile and email open after you send."}
        </p>
      ) : contact.needAccept ? (
        <p className="pv-contact-note">Mobile and email open only after this profile accepts your interest.</p>
      ) : contact.awaitingReview ? (
        <p className="pv-contact-note">Under review. Contact opens when live.</p>
      ) : busy ? (
        <p className="pv-contact-note">Opening contact…</p>
      ) : contact.canReveal ? (
        ask ? (
          <div className="pv-contact-ask">
            {fail ? <p className="pv-contact-note">{fail}</p> : null}
            <button type="button" onClick={onConfirm} disabled={busy}>
              View contact
            </button>
            <button type="button" onClick={() => setAsk(false)}>
              Not now
            </button>
          </div>
        ) : (
          <button type="button" className="pv-contact-open" onClick={() => setAsk(true)}>
            View contact
          </button>
        )
      ) : (
        <p className="pv-contact-note">
          No contact views left this period. <Link href="/app/plans">See plans</Link>
        </p>
      )}
    </section>
  );
}

/** One withheld mark + one tip — never mix “Hidden” and “Locked” reasons on the same profile. */
function HeldMark({ tip }: { tip: string }) {
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (btnRef.current?.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const sheet =
    open && host && tip ? (
      <div
        className="pv-held-layer"
        role="presentation"
        onClick={() => setOpen(false)}
      >
        <div
          ref={cardRef}
          className="pv-held-card"
          role="dialog"
          aria-modal="true"
          aria-label="Why this is hidden"
          onClick={(event) => event.stopPropagation()}
        >
          <p className="pv-held-card-kicker">Hidden</p>
          <p className="pv-held-card-copy">{tip}</p>
          <button type="button" className="pv-held-card-ok" onClick={() => setOpen(false)}>
            OK
          </button>
        </div>
      </div>
    ) : null;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`pv-lock-chip${open ? " is-open" : ""}`}
        aria-label={`Hidden. ${tip}`}
        aria-expanded={open}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        Hidden
      </button>
      {sheet && host ? createPortal(sheet, host) : null}
    </>
  );
}

function KundaliMatchFold({ match, masked }: { match: KundaliMatch; masked?: boolean }) {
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

function DetailTiles({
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

function PlanLock({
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

function ListingStatus({ status, needMobile }: { status?: string | null; needMobile?: boolean }) {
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

function ReadyBanner({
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
        <p>New media awaits approval.</p>
      </aside>
    );
  }
  const left = Math.max(0, pending);
  const both = needComplete && needPlan;
  const kicker = both
    ? "Profile and plan open the full story"
    : needComplete
      ? "Your biodata opens the full story"
      : planLapsed
        ? "Your licence has ended"
        : "A live plan opens the full story";
  const title = both
    ? "Complete your must-haves and keep a live plan to unlock education, family, kundali and contact."
    : needComplete
      ? "Finish your must-haves to unlock education, family, kundali and contact."
      : planLapsed
        ? "You can see a short profile only. Renew to send interest, chat, and open education, family, kundali, extra photos and contact."
        : "Start a live plan to unlock education, family, kundali, extra photos and contact.";
  const body = both
    ? `Must-have is at ${pct}%, with ${left} required ${left === 1 ? "detail" : "details"} still open, and there is no live plan on this account yet. Finish both, then this family's full story opens.`
    : needComplete
      ? pct > 0
        ? `Must-have is at ${pct}%. ${
            left === 0
              ? "A little polish still waits, then the full story opens."
              : `${left} required ${left === 1 ? "detail still waits" : "details still wait"} for your hand.`
          }`
        : "Complete your own profile first. Then this family's details, extra photos, and contact will open."
      : planLapsed
        ? "Interest, chat and contact stay closed until this profile has a live licence again."
        : "A live plan keeps the full story open: details, extra photos, video, voice, requests and contact.";
  return (
    <aside className="pv-ready-banner" role="status">
      <p className="pv-ready-kicker">{kicker}</p>
      <h2>{title}</h2>
      <p>{body}</p>
      <div className="pv-ready-actions">
        {needComplete ? <Link href={finishHref}>Complete my profile</Link> : null}
        {needPlan ? (
          <Link href="/app/plans" className={needComplete ? "is-soft" : undefined}>
            {planLapsed ? "Renew licence" : "See plans"}
          </Link>
        ) : null}
      </div>
    </aside>
  );
}

export function ProfileRedesign(props: ProfileData) {
  const router = useRouter();
  const [shortlistMsg, setShortlistMsg] = useState<string | null>(null);
  const [listed, setListed] = useState(props.shortlisted);
  const [mounted, setMounted] = useState(false);
  const shortlistGen = useRef(0);
  const toastTimer = useRef(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [videoOpen, setVideoOpen] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const photos = props.photoUrls?.length ? props.photoUrls : props.photoUrl ? [props.photoUrl] : [];
  const liveThread = mergePeerThread(props.thread, readPeerThread(props.id, props.chat?.myProfileId));
  const peerBlocked = isPeerBlocked(props.id, props.chat?.myProfileId);
  const gate = props.preview
    ? false
    : otherProfileLocked({
        own: props.own,
        needComplete: props.needComplete,
        needPlan: props.needPlan,
      });
  const visiblePhotos = gate ? photos.slice(0, 1) : photos;
  const locked = gate;
  const holdTip = profileHoldReason({
    needComplete: props.needComplete,
    needPlan: props.needPlan,
    planLapsed: props.planLapsed,
    thread: liveThread,
  });
  const lockHref = props.needComplete ? props.finishHref : "/app/plans";
  const lockCta = props.needComplete
    ? "Complete my profile"
    : props.planLapsed
      ? "Renew licence"
      : "See plans";
  const lockMessage = props.needComplete && props.needPlan
    ? "Finish your profile and renew your plan. Interest, chat and contact stay closed until both are done."
    : props.needComplete
    ? PROFILE_FINISH_LINE
    : props.planLapsed
      ? "Your licence has ended. This is a short view. Renew to send interest and open the full profile."
      : "A live plan unlocks the full profile, extra photos, video and voice.";
  const personalDetails = (props.details ?? []).filter((group) => group.title === "Personal");
  const closedDetails = (props.details ?? []).filter((group) => group.title !== "Personal");
  const spark = !props.preview && !props.own && props.user && !peerBlocked ? (
    <BirdDock
      inline
      profileId={props.id}
      interestId={props.interestId}
      thread={liveThread}
      outcome={props.outcome}
      canSend={props.canSend}
      needPlan={props.needPlan}
      planLapsed={props.planLapsed}
      needQuota={props.needQuota}
      needMobile={props.needMobile}
      holdTip={!props.canSend && (props.needMobile || props.needComplete) ? ownerGateLine({ mobile: props.needMobile, details: props.needComplete }) ?? "" : ""}
      needDaily={props.needDaily}
      awaitingReview={props.awaitingReview}
      quotaLeft={props.quotaLeft}
      quotaUsed={props.quotaUsed}
      quotaLimit={props.quotaLimit}
      dailyLeft={props.dailyLeft}
      daysLeft={props.daysLeft}
      accessKind={props.accessKind}
      finishHref={props.finishHref}
      chat={props.chat}
    />
  ) : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("safety");
    const contact = params.get("contact");
    const err = params.get("error");
    const accepted = params.get("accepted");
    if (code === "shortlisted") setShortlistMsg("Added to shortlist");
    if (code === "unshortlisted") setShortlistMsg("Removed from shortlist");
    if (code === "shortlist_error") setShortlistMsg("Could not update shortlist");
    if (err === "incomplete") setShortlistMsg("Fill every required detail first, then you can send a request or view contact.");
    if (accepted === "1") setShortlistMsg("Interest accepted. Profile unlocked.");
    if (contact === "1") {
      const left = props.contact?.left;
      setShortlistMsg(
        left == null ? "Contact shown." : `Contact shown · ${left} left.`,
      );
    }
    if (code || contact === "1" || err === "incomplete" || accepted === "1") {
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 3200);
    }
  }, []);

  function flashShortlist(text: string) {
    setShortlistMsg(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 2200);
  }

  function onShortlistClick() {
    const next = !listed;
    const gen = ++shortlistGen.current;
    setListed(next);
    flashShortlist(next ? "Added to shortlist" : "Removed from shortlist");
    void saveShortlist(props.id, next).then((res) => {
      if (gen !== shortlistGen.current) return;
      if (!res.ok) {
        setListed(!next);
        flashShortlist("Could not update shortlist");
      }
    });
  }

  useEffect(() => {
    const open = lightbox !== null || videoOpen !== null;
    if (!open) return;
    const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const scroller = document.querySelector(".discover-scrollport, .app-main");
    const scrollerY = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous || "";
      document.body.style.overflow = "";
      document.body.style.touchAction = "pan-y";
      if (scroller instanceof HTMLElement) {
        scroller.style.overflowY = "auto";
        scroller.style.touchAction = "pan-y";
        scroller.scrollTop = scrollerY;
      }
      const restore = () => {
        window.scrollTo(0, y);
        document.documentElement.scrollTop = y;
        document.body.scrollTop = y;
        if (scroller instanceof HTMLElement) scroller.scrollTop = scrollerY;
      };
      restore();
      window.requestAnimationFrame(restore);
    };
  }, [lightbox, videoOpen]);

  useEffect(() => {
    if (lightbox === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setLightbox(null);
      if (event.key === "ArrowRight") setLightbox((i) => (i == null ? i : (i + 1) % visiblePhotos.length));
      if (event.key === "ArrowLeft") setLightbox((i) => (i == null ? i : (i - 1 + visiblePhotos.length) % visiblePhotos.length));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, visiblePhotos.length]);

  return (
    <div className="pv-shell">
      {!props.preview && !props.own ? (
        <LiveRefresh tables={["interests", "member_blocks"]} debounceMs={80} />
      ) : null}
      {shortlistMsg ? <div className="pv-toast">{shortlistMsg}</div> : null}
      <nav className="pv-close-bar" aria-label="Leave profile">
        <BackLink
          fallback={props.own ? (props.closeHref ?? "/") : (props.closeHref ?? "/browse")}
          className={`pv-close ${btnClose}`}
        >
          {props.own ? "Close" : (props.closeLabel ?? "Close")}
        </BackLink>
        {!props.own && !props.preview ? (
          <ProfileSwipe profileId={props.id} disabled={lightbox !== null || videoOpen !== null} />
        ) : null}
      </nav>
      {peerBlocked ? (
        <p className="pv-staff-preview" role="status">
          Profile blocked. You will not see each other any more.
        </p>
      ) : null}
      {props.preview ? (
        <p className="pv-staff-preview" role="status">
          Staff preview · view only. This does not send a request, start a chat, or change their account.
        </p>
      ) : null}
      <header className={`pv-hero${props.own ? " is-own" : ""}`}>
        <KindMark type={props.profileType} className="pv-kind" />
        <div className="pv-intro">
          <p className="pv-kicker">{props.memberCode ? <span className="member-code">{props.memberCode}</span> : "Member"}</p>
          {props.outcomeNote ? <p className="pv-interest-tip">{props.outcomeNote}</p> : null}
          <h1>
            {props.name}
            {props.surname ? ` ${props.surname}` : ""}
            {props.house === "staff" ? (
              <span className="pv-house is-staff" title="Staff" aria-label="Staff">
                ★
              </span>
            ) : null}
            {props.house === "admin" ? (
              <span className="pv-house is-admin" title="Admin" aria-label="Admin">
                ♔
              </span>
            ) : null}
          </h1>
          <p className="pv-meta">
            <span>Created by: <strong>{props.creator.label}</strong></span>
            {props.creator.familyManaged ? <span>Family may reply</span> : null}
          </p>
          {props.own ? <ListingStatus status={props.listingStatus} needMobile={props.needMobile} /> : null}
          {props.lastSeen ? (
            <p className="pv-meta">
              <span className="pv-live">{props.lastSeen}</span>
            </p>
          ) : null}
        </div>
        {!props.preview && !props.own && props.user ? (
          <div className="pv-top-actions">
            <button
              type="button"
              className={`pv-ico-btn pv-short${listed ? " is-on" : ""}`}
              aria-label={listed ? "Shortlisted" : "Shortlist"}
              data-tip={listed ? "Shortlisted" : "Shortlist"}
              onClick={onShortlistClick}
            >
              {listed ? "♥" : "♡"}
            </button>
            <SafetyProfileControl
              icons
              profileId={props.id}
              returnTo={props.closeHref ?? "/browse"}
              name={props.name}
            />
          </div>
        ) : !props.preview && props.own && props.editHref ? (
          <div className="pv-top-actions is-own-tools">
            <HardNavLink href={props.editHref} className="pv-edit">
              Edit profile
            </HardNavLink>
            <Link href="/app/settings" className="pv-privacy">
              Privacy
            </Link>
          </div>
        ) : null}
        {(props.kundali?.total != null || props.kundaliHeld || props.kundaliUnavailable || (props.fitScore && props.fitScore.total > 0)) && !gate ? (
          <p className="pv-scores">
            {props.kundali?.total != null ? (
              <span className="pv-match-chip">
                Kundali {props.kundali.total}/{props.kundali.max ?? 36}
                {props.kundali.label ? ` · ${props.kundali.label}` : ""}
              </span>
            ) : props.kundaliHeld ? (
              <span className="pv-match-chip pv-match-chip-lock">
                Kundali <HeldMark tip={holdTip} />
              </span>
            ) : props.kundaliUnavailable ? (
              <span className="pv-match-chip" title="Date of birth alone is not enough. Kundali needs birth time, Rashi and Nakshatra on Faith & Kundali.">
                {props.kundaliUnavailableLabel || "Kundali needs birth time, Rashi & Nakshatra"}
              </span>
            ) : null}
            {props.fitScore && props.fitScore.total > 0 ? (
              <span className="pv-match-chip is-fit">
                Profile {props.fitScore.hit}/{props.fitScore.total}
                {` · ${Math.round((props.fitScore.hit / props.fitScore.total) * 100)}% fit`}
              </span>
            ) : null}
          </p>
        ) : null}
        {(() => {
          const shown = visibleVerificationMarks(props.verify ?? [], Boolean(props.own));
          if (!shown.length) return null;
          return (
            <div className="pv-verify-block">
              <ul className="pv-verify" aria-label="Verification">
                {shown.map((item) => {
                  const optionalOff = Boolean(item.optional && !item.on);
                  const state = item.on ? "verified" : optionalOff ? "optional" : "unverified";
                  return (
                    item.id === "mobile" && !item.on && props.own ? (
                      <li key={item.id} className="is-optional">
                        <button type="button" className="pv-identity-btn" onClick={() => setMobileOpen(true)}>
                          Mobile · verify
                        </button>
                      </li>
                    ) : optionalOff && props.own ? (
                      <li key={item.id} className="is-optional">
                        <Link href="/app/verification" className="pv-identity-btn">
                          Identity · optional
                        </Link>
                      </li>
                    ) : (
                      <li key={item.id} className={item.on ? "is-on" : "is-off"} aria-label={`${item.label} ${state}`}>
                        <span aria-hidden>{item.on ? "✓" : "✕"}</span>
                        {item.label}
                        <em>{state}</em>
                      </li>
                    )
                  );
                })}
              </ul>
            </div>
          );
        })()}
      </header>

      {gate ? (
        <ReadyBanner
          needComplete={Boolean(props.needComplete)}
          needPlan={Boolean(props.needPlan)}
          pct={props.viewerReadyPct ?? 0}
          pending={props.pendingEssentials ?? 0}
          finishHref={props.finishHref}
        />
      ) : props.targetAwaitingReview ? (
        <ReadyBanner
          needComplete={false}
          needPlan={false}
          targetAwaitingReview
          pct={props.viewerReadyPct ?? 0}
          pending={props.pendingEssentials ?? 0}
          finishHref={props.finishHref}
        />
      ) : null}

      {props.matches?.length && !gate ? (
        <div className="pv-match-banner" aria-label="Matching points">
          <span className="pv-match-kicker">
            <CoupleMark className="pv-couple" />
            Why this fits
          </span>
          <div className="pv-match-mask">
            <div className="pv-match-track">
              {[...props.matches, ...props.matches].map((item, i) => (
                <span key={`${item}-${i}`} className="pv-match-pill">
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="pv-layout">
        <div className="pv-main">
          {personalDetails.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">▣</span>
                <span>Personal</span>
              </div>
              <DetailTiles groups={personalDetails} mask={locked && !props.planLapsed} holdTip={holdTip} />
            </section>
          ) : null}

          {closedDetails.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">▣</span>
                <span>Education, family & more</span>
              </div>
              <DetailTiles groups={closedDetails} mask={locked && !props.planLapsed} holdTip={holdTip} />
            </section>
          ) : null}

          {props.hope?.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">
                  <CoupleMark className="pv-couple" />
                </span>
                <span>Partner preference</span>
                {props.fitScore && props.fitScore.total > 0 && !locked ? (
                  <em className="pv-hope-fit">
                    You match {props.fitScore.hit} of {props.fitScore.total}. A difference does not stop interest.
                  </em>
                ) : null}
              </div>
              <div className="pv-hope">
                {props.hope.map((item) => (
                  <div
                    key={item.k}
                    className={`pv-chip${locked ? "" : item.fit === true ? " is-yes" : item.fit === false ? " is-no" : ""}`}
                  >
                    <span>{item.k}</span>
                    {item.lock || locked ? <HeldMark tip={holdTip} /> : <strong>{item.v}</strong>}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

        </div>

        <aside className="pv-media-col">
          {props.own && props.readiness ? (
            <div className="pv-complete-dock">
              <CompletenessMeter
                profileId={props.id}
                mandatoryPct={props.readiness.mandatoryPct}
                overallPct={props.readiness.overallPct}
                mandatoryFilled={props.readiness.mandatoryFilled}
                mandatoryTotal={props.readiness.mandatoryTotal}
                overallFilled={props.readiness.overallFilled}
                overallTotal={props.readiness.overallTotal}
                pendingMandatory={props.readiness.pendingMandatory}
                pendingRecommended={props.readiness.pendingRecommended}
                withHouse={props.readiness.withHouse}
                mobileConfirmed={props.mobileConfirmed}
              />
            </div>
          ) : null}
          <p className="pv-media-title">
            <span className="pv-ico" aria-hidden>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            Photos
          </p>
          <div className="pv-media-strip">
            {props.photoHeld ? (
              <button type="button" className="pv-frame is-held" aria-describedby="pv-held-tip">
                <span>Hidden</span>
                <p id="pv-held-tip" className="pv-held-tip" role="tooltip">
                  {holdTip}
                </p>
              </button>
            ) : visiblePhotos.length ? (
              visiblePhotos.map((src, i) => (
                <button key={src + i} type="button" className="pv-frame" onClick={() => setLightbox(i)} aria-label={`Enlarge photo ${i + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  {props.own && props.photoNote && i === 0 ? <em>Hidden</em> : null}
                </button>
              ))
            ) : !props.videoUrls?.length ? (
              <div className="pv-frame is-blank">{props.name.slice(0, 1)}</div>
            ) : null}
            {props.videoHeld ? (
              <button type="button" className="pv-frame is-held is-video" aria-describedby="pv-video-held-tip">
                <span className="pv-held-mark">
                  <b aria-hidden>▶</b>
                  Hidden
                </span>
                <p id="pv-video-held-tip" className="pv-held-tip" role="tooltip">
                  {holdTip}
                </p>
              </button>
            ) : null}
            {props.videoUrls?.map((src, i) => (
              <button key={src} type="button" className="pv-frame is-video" onClick={() => setVideoOpen(i)} aria-label={`Play video ${i + 1}`}>
                <VideoThumb src={src} />
                <span aria-hidden>▶</span>
              </button>
            ))}
          </div>
          {spark ? <div className="pv-spark-box">{spark}</div> : null}
          {props.contact && !props.preview ? (
            <ContactPanel profileId={props.id} contact={props.contact} />
          ) : props.preview && props.contact ? (
            <section className="pv-contact">
              <p className="pv-contact-title">
                <span className="pv-ico" aria-hidden>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 4h4l2 4-2 1a12 12 0 0 0 5 5l1-2 4 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
                  </svg>
                </span>
                Contact details
              </p>
              <ul>
                <li>
                  <span>Mobile</span>
                  <strong>{props.contact.mobile || "Not on file"}</strong>
                </li>
                <li>
                  <span>Email</span>
                  <strong>{props.contact.email || "Not on file"}</strong>
                </li>
              </ul>
            </section>
          ) : null}
          {props.voiceUrls?.length ? (
            <PlanLock on={locked} href={lockHref} cta={lockCta} message={lockMessage}>
              <>
                {props.voiceUrls.map((src) => (
                  <VoicePlayer key={src} src={src} />
                ))}
              </>
            </PlanLock>
          ) : null}
          {!props.photoHeld && !visiblePhotos.length && !props.videoUrls?.length && !props.voiceUrls?.length ? (
            <p className="pv-media-empty">No photo, video or voice yet.</p>
          ) : null}
        </aside>
      </div>

      {mounted && mobileOpen
        ? createPortal(
            <div className="pv-mobile-pop" role="dialog" aria-modal="true" aria-label="Verify mobile" onClick={() => setMobileOpen(false)}>
              <div className="pv-mobile-sheet" onClick={(event) => event.stopPropagation()}>
                <p className="pv-mobile-crest" aria-hidden>✦</p>
                <p className="pv-mobile-kicker">WhatsApp</p>
                <p className="pv-mobile-title">Verify mobile</p>
                <p className="pv-mobile-line">Enter the number, then the code we send.</p>
                <MobileOtpField
                  profileId={props.id}
                  defaultMobile={props.mobileNumber ?? ""}
                  verified={false}
                  onVerified={() => {
                    setMobileOpen(false);
                    router.refresh();
                  }}
                />
                <button type="button" className="pv-identity-btn" onClick={() => setMobileOpen(false)}>
                  Close
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}

      {mounted && lightbox !== null && visiblePhotos[lightbox]
        ? createPortal(
            <div
              className="pv-lightbox is-photo"
              role="dialog"
              aria-modal="true"
              aria-label="Enlarged photo"
              onClick={() => setLightbox(null)}
            >
              <div className="pv-lightbox-stage" onClick={(event) => event.stopPropagation()}>
                <button
                  type="button"
                  className="pv-lightbox-nav"
                  onClick={() => setLightbox((i) => (i == null ? 0 : (i - 1 + visiblePhotos.length) % visiblePhotos.length))}
                  aria-label="Previous photo"
                >
                  ‹
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={visiblePhotos[lightbox]} alt={`${props.name} photo ${lightbox + 1}`} />
                <button
                  type="button"
                  className="pv-lightbox-nav is-next"
                  onClick={() => setLightbox((i) => (i == null ? 0 : (i + 1) % visiblePhotos.length))}
                  aria-label="Next photo"
                >
                  ›
                </button>
              </div>
              <button
                type="button"
                className={`pv-lightbox-close ${btnClose}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setLightbox(null);
                }}
              >
              Close
            </button>
          </div>,
          document.body,
        )
      : null}

      {mounted && videoOpen !== null && props.videoUrls?.[videoOpen]
        ? createPortal(
            <div className="pv-lightbox is-video" role="dialog" aria-modal="true" aria-label="Video" onClick={() => setVideoOpen(null)}>
              <div className="pv-lightbox-video media-preview" onClick={(event) => event.stopPropagation()}>
                <VideoPlayer src={props.videoUrls[videoOpen]} autoPlay />
                <MediaMark line={watermarkLine(props.name)} />
              </div>
              <button type="button" className={`pv-lightbox-close ${btnClose}`} onClick={() => setVideoOpen(null)}>
                Close
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
