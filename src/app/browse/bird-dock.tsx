"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { sendInterest } from "@/app/app/profiles/actions";
import { markPeekRead, respondInterest, sendPeekChat } from "@/app/app/match/actions";
import { peekChatUnreadCount } from "@/lib/match/peek-chat-unread";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import type { InterestThread } from "@/lib/match/interest-status";
import { mergePeerThread, rememberPeerThread, readPeerThread } from "@/lib/match/peer-live";
import { formatIstTime } from "@/lib/time/ist";
import Link from "next/link";
import { ChatIcon } from "@/components/chat-icon";
import { emitQuotaSoft } from "@/components/quota-soft-toast";
import { buildQuotaSoftNotice } from "@/lib/membership/quota-notice";
import { DAILY_LIMIT_CTA, DAILY_LIMIT_MESSAGE, DAILY_NEW_FAMILY_CAP } from "@/lib/membership/quota";
import type { MembershipKind } from "@/lib/membership/access";

export type PeekChatNote = {
  id: string;
  sender_profile_id: string;
  body: string;
  created_at: string;
  read_at?: string | null;
  pending?: boolean;
};

type Phase = "enter" | "idle" | "peck" | "send" | "deliver";

const CHIRPS: Record<string, string[]> = {
  none: [
    "If this profile feels right, send a request.",
    "A warm request is how families begin talking.",
    "One thoughtful request. That is all it takes.",
  ],
  sent: ["Your request is with them. Give them a little time."],
  received: ["They sent you a request. You can accept or decline it here."],
  accepted: [
    "You are connected. Open chat and keep it kind.",
    "The request was accepted. A short hello goes a long way.",
    "Stay on MarriageConnect first. Do not share mobile or email until you trust them.",
  ],
  closed: ["You can send a fresh request if this still feels right."],
  declined: ["They declined this request. You can send a new one if this still feels right."],
  expired: ["This interest expired with no reply. You can send the request again."],
  plan: ["A live plan unlocks sending a request on this profile."],
  lapsed: ["Your licence has ended. The details are locked. Renew to read them, send interest, or write a message."],
  quota: ["These profiles are used on this plan. Five more adds five extra profiles."],
  daily: [DAILY_LIMIT_MESSAGE],
  finish: ["Complete your own profile first, then you can send a request."],
  review: ["Under review. Requests open when live."],
  peck: ["Ready when you are."],
};

function chirpPool(
  thread: InterestThread,
  needPlan: boolean,
  planLapsed = false,
  needQuota: boolean,
  needDaily: boolean,
  canSend: boolean,
  awaitingReview: boolean,
  outcome?: "declined" | "expired" | "deleted" | null,
) {
  if (thread === "closed" && outcome === "declined") return CHIRPS.declined;
  if (thread === "closed" && outcome === "expired") return CHIRPS.expired;
  if (thread === "none" && needPlan) return planLapsed ? CHIRPS.lapsed : CHIRPS.plan;
  if (thread === "none" && needDaily) return CHIRPS.daily;
  if (thread === "none" && needQuota) return CHIRPS.quota;
  if (thread === "none" && awaitingReview) return CHIRPS.review;
  if (thread === "none" && !canSend) return CHIRPS.finish;
  return CHIRPS[thread] ?? CHIRPS.none;
}

function dayLabel(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const today = new Date();
  const sameDay = at.toDateString() === today.toDateString();
  if (sameDay) return "Today";
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (at.toDateString() === y.toDateString()) return "Yesterday";
  return at.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function chatRoot() {
  let node = document.getElementById("shree-chat-root");
  if (!node) {
    node = document.createElement("div");
    node.id = "shree-chat-root";
    document.body.appendChild(node);
  }
  return node;
}

function Tick({ mine, pending, readAt }: { mine: boolean; pending?: boolean; readAt?: string | null }) {
  if (!mine) return null;
  if (pending) return <span className="bird-wa-tick">Sending</span>;
  const seen = readAt ? new Date(readAt) : null;
  if (seen && !Number.isNaN(seen.getTime())) {
    return <span className="bird-wa-tick is-read">Seen {formatIstTime(seen)}</span>;
  }
  return <span className="bird-wa-tick">Sent</span>;
}

function GoldBird({ carry }: { carry?: "heart" | "mail" | null }) {
  return (
    <svg className="gold-bird-svg" viewBox="0 0 72 48" aria-hidden>
      <g className="gold-bird-body">
        <ellipse cx="34" cy="28" rx="16" ry="10" fill="#fde68a" />
        <ellipse cx="38" cy="26" rx="12" ry="8" fill="#e8b84a" />
        <circle cx="52" cy="20" r="7.2" fill="#f5c84c" />
        <circle cx="54.5" cy="18.5" r="1.6" fill="#3f0e0d" />
        <path d="M58 21 L66 23 L58 25 Z" fill="#9a3412" />
        <g className="gold-bird-wing">
          <path d="M28 24 C12 8 8 22 24 30 C18 22 24 16 28 24 Z" fill="#d4a017" />
        </g>
        <path d="M18 30 C12 34 10 40 16 38 C22 36 22 32 18 30 Z" fill="#b45309" />
        <path d="M48 36 L50 44 L46 42 Z" fill="#7c2d12" />
        <path d="M42 36 L43 44 L39 41 Z" fill="#7c2d12" />
      </g>
      {carry === "heart" ? (
        <path
          className="gold-bird-heart"
          d="M12 14 C12 10 18 10 18 14 C18 10 24 10 24 14 C24 20 18 24 18 24 C18 24 12 20 12 14 Z"
          fill="#be123c"
        />
      ) : null}
      {carry === "mail" ? (
        <g className="gold-bird-mail">
          <rect x="6" y="4" width="18" height="12" rx="1.6" fill="#fff8e7" stroke="#b8894c" />
          <path d="M6 4 L15 12 L24 4" fill="none" stroke="#6f1d1b" strokeWidth="1.4" />
        </g>
      ) : null}
    </svg>
  );
}

export function BirdDock({
  profileId,
  interestId,
  thread,
  outcome = null,
  canSend,
  needPlan,
  planLapsed = false,
  needQuota,
  needMobile = false,
  holdTip = "",
  needDaily = false,
  awaitingReview = false,
  quotaLeft,
  quotaUsed = 0,
  quotaLimit = null,
  dailyLeft = null,
  daysLeft = 0,
  accessKind = "welcome",
  finishHref,
  chat,
  inline = false,
}: {
  profileId: string;
  interestId: string | null;
  thread: InterestThread;
  outcome?: "declined" | "expired" | "deleted" | null;
  canSend: boolean;
  needPlan: boolean;
  planLapsed?: boolean;
  needQuota: boolean;
  needMobile?: boolean;
  holdTip?: string;
  needDaily?: boolean;
  awaitingReview?: boolean;
  quotaLeft: number | null;
  quotaUsed?: number;
  quotaLimit?: number | null;
  dailyLeft?: number | null;
  daysLeft?: number;
  accessKind?: MembershipKind;
  finishHref: string;
  inline?: boolean;
  chat?: {
    myProfileId: string | null;
    threadId: string | null;
    notes: PeekChatNote[];
    live: boolean;
    name: string;
    photo: string | null;
    seen: string | null;
  };
}) {
  const mounted = useMounted();
  const [phase, setPhase] = useState<Phase>("enter");
  const [open, setOpen] = useState(false);
  const [badge, setBadge] = useState(0);
  const [line, setLine] = useState(0);
  const [draft, setDraft] = useState("");
  const [extra, setExtra] = useState<PeekChatNote[]>([]);
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const viewerId = chat?.myProfileId ?? null;
  const [localThread, setLocalThread] = useState(() => mergePeerThread(thread, readPeerThread(profileId, viewerId)));
  const threadKey = `${profileId}|${thread}|${viewerId}`;
  const [seenThreadKey, setSeenThreadKey] = useState(threadKey);
  if (seenThreadKey !== threadKey) {
    setSeenThreadKey(threadKey);
    setLocalThread(mergePeerThread(thread, readPeerThread(profileId, viewerId)));
  }
  useEffect(() => {
    if (thread !== "none") rememberPeerThread(profileId, thread, viewerId);
  }, [profileId, thread, viewerId]);
  const acted = useRef(false);
  const inbound = useRef(0);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const openedAt = useRef(0);
  const host = mounted ? chatRoot() : null;
  const chatOpenable = !holdTip && (localThread === "sent" || localThread === "received" || localThread === "accepted");
  const chatTip = holdTip
    ? holdTip
    : awaitingReview && chatOpenable
      ? "Under review. Sending opens when live."
      : localThread === "sent" || localThread === "accepted"
        ? "Interest is already sent. Open chat when it is allowed."
        : localThread === "received"
          ? "Accept or decline this interest first."
          : localThread === "closed"
            ? outcome === "declined"
              ? "They declined this request."
              : outcome === "expired"
                ? "This interest expired. You can send the request again."
                : "This chat is closed."
            : "Send a request first. Chat opens once the interest is sent.";
  const pool = phase === "peck" ? CHIRPS.peck : chirpPool(localThread, needPlan, planLapsed, needQuota, needDaily, canSend, awaitingReview, outcome);
  const chirp = pool[line % pool.length];
  const name = chat?.name ?? "Match";
  const [liveNotes, setLiveNotes] = useState<PeekChatNote[]>([]);
  const [liveRead, setLiveRead] = useState<Record<string, string>>({});
  const notes = useMemo(() => {
    const base = chat?.notes ?? [];
    const seen = new Set(base.map((note) => note.id));
    const server = [...base, ...liveNotes.filter((note) => !seen.has(note.id))].map((note) =>
      liveRead[note.id] ? { ...note, read_at: liveRead[note.id] } : note,
    );
    const pending = extra.filter(
      (row) =>
        !server.some(
          (note) => note.body === row.body && note.sender_profile_id === row.sender_profile_id,
        ),
    );
    return [...server, ...pending];
  }, [chat?.notes, extra, liveNotes, liveRead]);

  // Realtime: new messages and read receipts arrive without reloading the page.
  const threadId = chat?.threadId ?? null;
  const myProfileId = chat?.myProfileId ?? null;
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    if (!threadId) return;
    let cleanup = () => {};
    void import("@/lib/supabase/client").then(({ createClient }) => {
      const supabase = createClient();
      const channel = supabase
        .channel(`peek-chat:${threadId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` },
          (payload) => {
            const row = payload.new as PeekChatNote;
            setLiveNotes((prev) => (prev.some((note) => note.id === row.id) ? prev : [...prev, row]));
            if (row.sender_profile_id !== myProfileId) {
              if (openRef.current) {
                const seenAt = new Date().toISOString();
                setLiveRead((prev) => ({ ...prev, [row.id]: seenAt }));
                const data = new FormData();
                data.set("thread_id", threadId);
                data.set("to_profile_id", profileId);
                void markPeekRead(data);
              } else {
                setBadge((n) => n + 1);
                setPhase("deliver");
                window.setTimeout(() => setPhase("idle"), 1000);
              }
            }
          },
        )
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` },
          (payload) => {
            const row = payload.new as PeekChatNote;
            if (row.read_at) setLiveRead((prev) => ({ ...prev, [row.id]: row.read_at as string }));
          },
        )
        .subscribe();
      cleanup = () => void supabase.removeChannel(channel);
    });
    return () => cleanup();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the channel is tied to the thread, not the profile
  }, [threadId, myProfileId]);

  const lineKey = `${localThread}|${needPlan}|${needQuota}|${needDaily}|${canSend}|${awaitingReview}`;
  const [seenLineKey, setSeenLineKey] = useState(lineKey);
  if (seenLineKey !== lineKey) {
    setSeenLineKey(lineKey);
    setLine(0);
  }

  useEffect(() => {
    const id = window.setInterval(() => setLine((n) => n + 1), 6500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const unread = peekChatUnreadCount(notes, chat?.myProfileId);
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
      setBadge(0);
      inbound.current = unread;
      return;
    }
    if (unread > inbound.current && inbound.current > 0) {
      setBadge(unread);
      setPhase("deliver");
      const t = window.setTimeout(() => setPhase("idle"), 1000);
      inbound.current = unread;
      return () => window.clearTimeout(t);
    }
    setBadge(unread);
    inbound.current = unread;
  }, [notes, chat?.myProfileId, open]);

  useEffect(() => {
    if (!mounted) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
      setPhase("idle");
      return;
    }
    const land = window.setTimeout(() => setPhase("idle"), 1000);
    return () => window.clearTimeout(land);
  }, [mounted]);

  useEffect(() => {
    if (phase !== "idle" || acted.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const tick = window.setInterval(() => {
      if (acted.current || document.hidden) return;
      setPhase("peck");
      window.setTimeout(() => setPhase((p) => (p === "peck" ? "idle" : p)), 900);
    }, 17000);
    return () => window.clearInterval(tick);
  }, [phase, mounted]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onPageHide() {
      document.body.style.removeProperty("overflow");
    }
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!open || !stage) return;
    stage.scrollTop = stage.scrollHeight;
  }, [open, notes]);

  useEffect(() => {
    if (!open) return;
    const dock = dockRef.current;
    const apply = () => {
      const vv = window.visualViewport;
      if (!vv || !dock) return;
      const keyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      dock.style.setProperty("--bird-kb", `${keyboard}px`);
      dock.style.setProperty("--bird-vv-top", `${vv.offsetTop}px`);
    };
    apply();
    window.visualViewport?.addEventListener("resize", apply);
    window.visualViewport?.addEventListener("scroll", apply);
    return () => {
      window.visualViewport?.removeEventListener("resize", apply);
      window.visualViewport?.removeEventListener("scroll", apply);
      dock?.style.removeProperty("--bird-kb");
      dock?.style.removeProperty("--bird-vv-top");
    };
  }, [open]);

  function markActed() {
    acted.current = true;
  }

  function sparkErrorCopy(code: string | undefined) {
    if (code === "auth") return "Your session timed out. Sign in again, then send the request.";
    if (code === "incomplete") return "Finish your profile first, then send the request.";
    if (code === "mobile") return "Verify your mobile number first.";
    if (code === "plan") return planLapsed ? "Renew your licence to send a request." : "A live plan is needed to send a request.";
    if (code === "unavailable") return "This profile is not open for requests right now.";
    if (code === "self" || code === "need_profile") return "Choose your working profile, then try again.";
    if (code === "could_not_send") return "The request could not be sent just now. Please try again.";
    return "The request could not be sent. Please try again.";
  }

  function onSpark(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    markActed();
    const form = event.currentTarget;
    const data = new FormData(form);
    const rect = form.getBoundingClientRect();
    setSending(true);
    setFlash(null);
    setPhase("send");
    for (let i = 0; i < 3; i += 1) {
      const fly = document.createElement("span");
      fly.className = "pv-butterfly";
      fly.setAttribute("aria-hidden", "true");
      fly.style.left = `${rect.left + rect.width / 2 + (i - 1) * 22}px`;
      fly.style.top = `${rect.top}px`;
      fly.style.animationDelay = `${i * 0.12}s`;
      document.body.appendChild(fly);
      window.setTimeout(() => fly.remove(), 1800);
    }
    void sendInterest(data)
      .then((res) => {
        if (res.ok) {
          rememberPeerThread(profileId, "sent", viewerId);
          setLocalThread("sent");
          setFlash("Request sent. Their family will see it in Interests.");
          window.setTimeout(() => setPhase("idle"), 900);
          // Refresh RSC so reopen / chat thread id match the sent interest immediately.
          router.refresh();
          return;
        }
        const fallback = thread === "closed" ? "closed" : "none";
        rememberPeerThread(profileId, fallback, viewerId);
        setLocalThread(fallback);
        setPhase("idle");
        if (res.error === "daily" || res.error === "quota") {
          emitQuotaSoft(
            buildQuotaSoftNotice(
              { kind: accessKind, live: true, daysLeft },
              {
                limit: quotaLimit,
                used: quotaUsed,
                left: res.error === "quota" ? 0 : quotaLeft,
                canSend: false,
                touchedIds: [],
                dailyLimit: DAILY_NEW_FAMILY_CAP,
                dailyUsed: DAILY_NEW_FAMILY_CAP,
                dailyLeft: res.error === "daily" ? 0 : dailyLeft,
              },
              res.error,
            ),
          );
          return;
        }
        setFlash(sparkErrorCopy(res.error));
      })
      .catch(() => {
        const fallback = thread === "closed" ? "closed" : "none";
        rememberPeerThread(profileId, fallback, viewerId);
        setLocalThread(fallback);
        setPhase("idle");
        setFlash(sparkErrorCopy("could_not_send"));
      })
      .finally(() => {
        setSending(false);
      });
  }

  function openChat(event?: SyntheticEvent) {
    event?.preventDefault();
    event?.stopPropagation();
    markActed();
    openedAt.current = Date.now();
    setOpen(true);
    setBadge(0);
    const seenAt = new Date().toISOString();
    const patch: Record<string, string> = {};
    for (const note of notes) {
      if (note.sender_profile_id !== chat?.myProfileId && !note.read_at) patch[note.id] = seenAt;
    }
    if (Object.keys(patch).length) setLiveRead((prev) => ({ ...prev, ...patch }));
    const data = new FormData();
    if (chat?.threadId) data.set("thread_id", chat.threadId);
    data.set("to_profile_id", profileId);
    void markPeekRead(data).then((res) => {
      if (res?.ok) router.refresh();
    });
  }

  function closeChat(force = false) {
    if (!force && Date.now() - openedAt.current < 500) return;
    setOpen(false);
  }

  function onSend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    markActed();
    setOpen(true);
    setDraft("");
    setExtra((rows) => [
      ...rows,
      {
        id: `local-${Date.now()}`,
        sender_profile_id: chat?.myProfileId ?? "me",
        body: text,
        created_at: new Date().toISOString(),
        pending: true,
      },
    ]);
    const data = new FormData();
    if (chat?.threadId) data.set("thread_id", chat.threadId);
    data.set("to_profile_id", profileId);
    data.set("body", text);
    void sendPeekChat(data);
  }

  const perchLabel =
    sending || phase === "send"
      ? "Sending request…"
      : localThread === "sent"
        ? "Request sent"
        : localThread === "accepted"
          ? "Connected"
          : localThread === "received"
            ? "Reply now"
            : needPlan
              ? planLapsed
                ? "Renew licence"
                : "Unlock & send"
              : needDaily
                ? DAILY_LIMIT_CTA
                : needQuota
                ? "Five more"
                : needMobile
                  ? "Verify mobile"
                : canSend
                  ? localThread === "closed"
                    ? "Send again"
                    : "Send request"
                  : awaitingReview
                    ? "Awaiting review"
                    : "Finish profile";

  const panel =
    open && chatOpenable ? (
      <div ref={dockRef} className="bird-chat-layer is-wide" role="presentation">
        <button
          type="button"
          className="bird-wa-scrim"
          aria-label="Dismiss chat backdrop"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            closeChat();
          }}
        />
        <section
          className="bird-wa is-max"
          aria-label="Chat"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="bird-wa-head">
            <ChatAvatar name={name} src={chat?.photo} size="md" />
            <div className="bird-wa-who">
              <h2>{name}</h2>
              <p>{chat?.seen ?? "tap to chat"}</p>
            </div>
            <div className="bird-wa-tools">
              <button
                type="button"
                className="bird-wa-icon"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  closeChat(true);
                }}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          </header>
          <div className="bird-wa-stage" ref={stageRef}>
            <ul className="bird-wa-stream">
              {notes.length ? (
                notes.map((note, index, all) => {
                  const mine = note.sender_profile_id === chat?.myProfileId;
                  const prev = all[index - 1];
                  const stamp = dayLabel(note.created_at);
                  const showDay = !prev || dayLabel(prev.created_at) !== stamp;
                  return (
                    <li key={note.id}>
                      {showDay && stamp ? <p className="bird-wa-day">{stamp}</p> : null}
                      <div className={`bird-wa-row ${mine ? "is-mine" : "is-theirs"}`}>
                        {!mine ? <ChatAvatar name={name} src={chat?.photo} size="sm" /> : null}
                        <div className="bird-wa-bubble">
                          <p>{note.body}</p>
                          <time>
                            {formatIstTime(new Date(note.created_at))}
                            <Tick mine={mine} pending={note.pending} readAt={note.read_at} />
                          </time>
                        </div>
                      </div>
                    </li>
                  );
                })
              ) : (
                <li className="bird-wa-empty">Say hi. Keep it warm and short.</li>
              )}
            </ul>
          </div>
          {awaitingReview ? (
            <p className="bird-wa-lock is-review" role="status">
              Under review. Sending opens when live.
            </p>
          ) : chat?.live === false ? (
            <p className="bird-wa-lock">
              {planLapsed
                ? "Your licence has ended. Renew to send a message. "
                : "A live licence is required before you can send a message. "}
              <Link href="/app/plans">{planLapsed ? "Renew licence" : "See plans"}</Link>
            </p>
          ) : (
            <form onSubmit={onSend} className="bird-wa-composer">
              <textarea
                name="body"
                required
                maxLength={4000}
                rows={1}
                placeholder="Message"
                value={draft}
                enterKeyHint="send"
                autoComplete="off"
                autoCorrect="on"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <button type="submit" className="bird-wa-send" aria-label="Send" disabled={!draft.trim()}>
                ➤
              </button>
            </form>
          )}
        </section>
      </div>
    ) : null;

  return (
    <>
      <div className={`bird-dock${inline ? " is-inline" : ""}`} data-phase={phase} data-thread={localThread}>
        {open || holdTip ? null : (
          <p className="bird-chirp" aria-live="polite">
            {chirp}
          </p>
        )}

        <div className="bird-dock-stage">
          <span className="bird-dock-actor" aria-hidden>
            <GoldBird carry={phase === "send" ? "heart" : phase === "deliver" ? "mail" : null} />
          </span>

          {(localThread === "none" || localThread === "closed") && canSend ? (
            <div className="bird-dock-rite">
              <p className="bird-dock-rite-lead">A careful request to their family</p>
              <form onSubmit={onSpark}>
                <input type="hidden" name="to_profile_id" value={profileId} />
                <button type="submit" className="bird-dock-cta is-rite" disabled={sending}>
                  {perchLabel}
                  {quotaLeft !== null && !sending ? ` · ${quotaLeft}` : ""}
                </button>
              </form>
            </div>
          ) : null}

          {localThread === "none" && needPlan ? (
            <Link href="/app/plans" className="bird-dock-cta is-rite">
              {perchLabel}
            </Link>
          ) : null}

          {localThread === "none" && needDaily && !needPlan ? (
            <span className="bird-dock-cta is-sent" aria-disabled title={DAILY_LIMIT_MESSAGE}>
              {perchLabel}
            </span>
          ) : null}

          {localThread === "none" && holdTip && !needPlan ? (
            <span className="bird-dock-tip" data-tip={holdTip}>
              <Link href={finishHref} className="bird-dock-cta is-gate">
                {needMobile ? "Verify mobile" : "Finish profile"}
              </Link>
            </span>
          ) : null}

          {localThread === "none" && needQuota && !needPlan && !needDaily && !holdTip ? (
            <Link href="/app/plans" className="bird-dock-cta">
              {perchLabel}
            </Link>
          ) : null}

          {localThread === "none" && awaitingReview && !needPlan && !needQuota ? (
            <span className="bird-dock-cta" aria-disabled>
              {perchLabel}
            </span>
          ) : null}

          {localThread === "sent" ? (
            <button type="button" className="bird-dock-cta is-sent is-rite" disabled>
              Request sent
            </button>
          ) : null}

          {flash ? (
            <p className="bird-dock-flash" role="status">
              {flash}
            </p>
          ) : null}

          {localThread === "received" && interestId ? (
            <div className="bird-dock-reply">
              <form action={respondInterest}>
                <input type="hidden" name="interest_id" value={interestId} />
                <input type="hidden" name="decision" value="accepted" />
                <button type="submit" className="bird-dock-cta">Accept</button>
              </form>
              <form action={respondInterest}>
                <input type="hidden" name="interest_id" value={interestId} />
                <input type="hidden" name="decision" value="declined" />
                <button type="submit" className="bird-dock-cta is-quiet">Decline</button>
              </form>
            </div>
          ) : null}

          <button
              type="button"
              className={`bird-dock-chat bird-dock-tip${badge ? " has-mail" : ""}${phase === "deliver" ? " is-drop-in" : ""}${open ? " is-on" : ""}${chatOpenable ? "" : " is-muted"}`}
              data-tip={chatOpenable ? (open ? "Close chat" : "Open chat") : chatTip}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                if (!chatOpenable) return;
                if (open) closeChat(true);
                else openChat(event);
              }}
              aria-label={chatOpenable ? (open ? "Close chat" : "Open chat") : "Chat closed"}
              aria-expanded={open}
              aria-disabled={!chatOpenable}
            >
              <span className="bird-dock-chat-face" aria-hidden>
                <ChatIcon />
              </span>
              {badge > 0 && !open ? <i>{badge > 9 ? "9+" : badge}</i> : null}
            </button>
        </div>
      </div>
      {mounted && host && panel ? createPortal(panel, host) : null}
    </>
  );
}
