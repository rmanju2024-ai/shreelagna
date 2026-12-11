"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { deleteChatMessage, deleteChatThread, editChatMessage, sendPeekChat } from "@/app/app/match/actions";
import { ChatAvatar } from "@/app/app/chat/chat-avatar";
import { chatBodyLine } from "@/lib/match/chat-ui";
import { pinChatStageToEnd, scheduleChatStagePin } from "@/lib/match/salon-scroll";
import { formatIstTime, parseInstant } from "@/lib/time/ist";
import { buildSalonRows, firstUnreadIndex, messageMatchesQuery, type SalonMsg } from "@/lib/match/salon-thread";

type Msg = SalonMsg;

export function ThreadView({
  threadId,
  myProfileId,
  messages,
  canSend,
  peerName,
  peerPhoto,
  peerHref,
  presence,
  online,
  needPlan = false,
  planLapsed = false,
  frozen = false,
  closedNote,
  readOnly = false,
  readOnlyNote,
  sendLockBanner = null,
  backHref = "/app/chat",
  canDeleteThread = !readOnly,
  messagesUnavailable = false,
}: {
  threadId: string;
  myProfileId: string;
  messages: Msg[];
  canSend: boolean;
  peerName: string;
  peerPhoto?: string | null;
  peerHref?: string | null;
  presence: string;
  online: boolean;
  needPlan?: boolean;
  planLapsed?: boolean;
  frozen?: boolean;
  closedNote?: ReactNode;
  readOnly?: boolean;
  readOnlyNote?: ReactNode | null;
  /** Strong highlight when the owner cannot send (staff review, hold, …). */
  sendLockBanner?: { kind: string; title: string; body: string } | null;
  backHref?: string;
  canDeleteThread?: boolean;
  messagesUnavailable?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [goneIds, setGoneIds] = useState<string[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [headMenu, setHeadMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingThread, setDeletingThread] = useState(false);
  const [threadError, setThreadError] = useState(false);
  const [openedUnreadId] = useState(() => (readOnly ? undefined : messages[firstUnreadIndex(messages, myProfileId)]?.id));
  const [previousMessages, setPreviousMessages] = useState(messages);
  const [, startTransition] = useTransition();
  const lastScrolledLength = useRef<number | null>(null);
  const followEnd = useRef(true);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLTextAreaElement | null>(null);
  const sendLockRef = useRef(false);
  const threadDeleteLockRef = useRef(false);
  const nextTempId = useRef(0);
  const holdRef = useRef<number | null>(null);
  const draftBeforeEdit = useRef("");

  // Drop confirmed local rows once the next server snapshot includes their IDs.
  if (previousMessages !== messages) {
    setPreviousMessages(messages);
    setPending((current) => current.filter((row) => !messages.some((message) => message.id === row.id)));
  }
  const shown = useMemo(
    () => [...messages, ...pending.filter((row) => !messages.some((message) => message.id === row.id))],
    [messages, pending],
  );

  const rows = useMemo(
    () => buildSalonRows(shown, myProfileId, peerName, undefined, openedUnreadId),
    [shown, myProfileId, peerName, openedUnreadId],
  );
  const q = query.trim();
  const canChangeMessages = !readOnly && !frozen;
  const canUseMenu = Boolean(peerHref || canDeleteThread);
  const lockComposer = readOnly || frozen || messagesUnavailable;

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".inbox-unified");
    const vv = window.visualViewport;
    if (!root || !vv) return;
    const fit = () => {
      if (!document.body.classList.contains("is-chat-keyboard")) {
        root.style.height = "";
        root.style.maxHeight = "";
        return;
      }
      window.scrollTo(0, 0);
      const top = Math.max(0, root.getBoundingClientRect().top);
      const height = Math.max(220, Math.round(vv.height - top));
      root.style.height = `${height}px`;
      root.style.maxHeight = `${height}px`;
    };
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
      document.body.classList.remove("is-chat-keyboard");
      root.style.height = "";
      root.style.maxHeight = "";
    };
  }, []);

  // Open on the latest messages + composer (WhatsApp-style). Unread divider stays as a cue when scrolling up.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const isInitial = lastScrolledLength.current === null;
    if (lastScrolledLength.current === shown.length) return;
    lastScrolledLength.current = shown.length;

    if (!isInitial && !followEnd.current) return;

    if (isInitial) {
      followEnd.current = true;
      window.scrollTo(0, 0);
      return scheduleChatStagePin(() => stageRef.current, {
        shouldPin: () => followEnd.current,
        settleMs: 520,
        getEnd: () => endRef.current,
      });
    }

    pinChatStageToEnd(stage, endRef.current);
  }, [shown.length]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, [draft]);

  useEffect(() => {
    if (!menuId && !headMenu) return;
    function close(event: PointerEvent) {
      const node = event.target;
      if (node instanceof Element && node.closest(".salon-row.is-open, .salon-tools")) return;
      setMenuId(null);
      setHeadMenu(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menuId, headMenu]);

  useEffect(() => () => {
    if (holdRef.current !== null) window.clearTimeout(holdRef.current);
  }, []);

  function cancelEdit() {
    setEditingId(null);
    setDraft(draftBeforeEdit.current);
    setError(null);
  }

  function send() {
    if (!canSend || !canChangeMessages || sendLockRef.current || threadDeleteLockRef.current) return;
    const body = draft.trim();
    if (!body) return;
    sendLockRef.current = true;
    setSubmitting(true);
    setError(null);
    const data = new FormData();
    data.set("thread_id", threadId);
    data.set("body", body);
    if (editingId) {
      data.set("message_id", editingId);
      setMenuId(null);
      boxRef.current?.focus();
      startTransition(async () => {
        const result = await editChatMessage(data).catch(() => null);
        sendLockRef.current = false;
        setSubmitting(false);
        if (!result || !result.ok) {
          setError("Couldn’t save the edit. Try again.");
          return;
        }
        cancelEdit();
        router.refresh();
      });
      return;
    }
    const temp: Msg = {
      id: `tmp-${++nextTempId.current}`,
      sender_profile_id: myProfileId,
      body,
      created_at: new Date().toISOString(),
      pending: true,
    };
    followEnd.current = true;
    setPending((prev) => [...prev, temp]);
    boxRef.current?.focus();
    startTransition(async () => {
      const result = await sendPeekChat(data).catch(() => null);
      sendLockRef.current = false;
      setSubmitting(false);
      if (!result || !result.ok) {
        setPending((prev) => prev.filter((row) => row.id !== temp.id));
        setError("Couldn’t send the message. Try again.");
        return;
      }
      setDraft("");
      setPending((prev) => prev.map((row) => (row.id === temp.id ? result.message : row)));
      router.refresh();
    });
  }

  function beginEdit(msg: Msg) {
    if (!canSend || sendLockRef.current || goneIds.includes(msg.id)) return;
    if (!editingId) draftBeforeEdit.current = draft;
    setMenuId(null);
    setEditingId(msg.id);
    setDraft(msg.body);
    setError(null);
    boxRef.current?.focus();
  }

  function clearHold() {
    if (holdRef.current) window.clearTimeout(holdRef.current);
    holdRef.current = null;
  }

  function startHold(msg: Msg, mine: boolean, gone: boolean) {
    if (!canChangeMessages || !mine || gone || msg.pending) return;
    clearHold();
    holdRef.current = window.setTimeout(() => setMenuId(msg.id), 420);
  }

  function remove(msg: Msg) {
    if (!canChangeMessages || sendLockRef.current || threadDeleteLockRef.current) return;
    setMenuId(null);
    setError(null);
    setGoneIds((prev) => (prev.includes(msg.id) ? prev : [...prev, msg.id]));
    const data = new FormData();
    data.set("thread_id", threadId);
    data.set("message_id", msg.id);
    startTransition(async () => {
      const result = await deleteChatMessage(data).catch(() => null);
      if (!result?.ok) {
        setGoneIds((prev) => prev.filter((id) => id !== msg.id));
        setError("Couldn’t delete the message. Try again.");
        return;
      }
      setPending((prev) => prev.filter((row) => row.id !== msg.id));
      router.refresh();
    });
  }

  async function removeThread(data: FormData) {
    if (!canDeleteThread || threadDeleteLockRef.current || sendLockRef.current) return;
    threadDeleteLockRef.current = true;
    setDeletingThread(true);
    setThreadError(false);
    const result = await deleteChatThread(data).catch(() => null);
    if (!result?.ok) {
      threadDeleteLockRef.current = false;
      setDeletingThread(false);
      setThreadError(true);
      return;
    }
    setConfirmDelete(false);
    router.replace(backHref, { scroll: false });
  }

  const person = (
    <>
      <ChatAvatar name={peerName} src={peerPhoto} size="sm" />
      <div>
        <h1>{peerName}</h1>
        <p className="salon-status">
          {online ? <span className="salon-dot" aria-hidden /> : null}
          {presence || "\u00a0"}
        </p>
      </div>
    </>
  );

  const lockBanner = sendLockBanner ? (
    <aside className={`salon-send-lock is-${sendLockBanner.kind}`} role="status" aria-live="polite">
      <strong>{sendLockBanner.title}</strong>
      <p>{sendLockBanner.body}</p>
    </aside>
  ) : null;

  return (
    <article className="salon-chat wa-app wc-pane">
      <header className="salon-head">
        <Link href={backHref} className="salon-back" aria-label="All chats" scroll={false}>
          ‹
        </Link>
        {peerHref ? (
          <Link href={peerHref} className="salon-person">
            {person}
          </Link>
        ) : (
          <div className="salon-person">{person}</div>
        )}
        <div className="salon-tools">
          <button
            type="button"
            className="salon-search-toggle"
            aria-label="Search in this chat"
            aria-expanded={searchOpen}
            onClick={() => {
              if (searchOpen) setQuery("");
              setSearchOpen(!searchOpen);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="M16 16.5 20 20.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <span>Search in this chat</span>
          </button>
          {canUseMenu ? (
            <button
              type="button"
              className="salon-icon"
              aria-label="Chat menu"
              aria-expanded={headMenu}
              onClick={() => setHeadMenu((open) => !open)}
            >
              ⋯
            </button>
          ) : null}
          {searchOpen ? (
            <input
              className="salon-search-box"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setQuery("");
                  setSearchOpen(false);
                }
              }}
              placeholder="Search this chat"
              aria-label="Search this chat"
              autoFocus
            />
          ) : null}
          {headMenu ? (
            <div className="salon-head-menu" role="menu">
              {peerHref ? (
                <Link href={peerHref} role="menuitem" onClick={() => setHeadMenu(false)}>
                  View profile
                </Link>
              ) : null}
              {canDeleteThread ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={submitting || deletingThread}
                  onClick={() => {
                    setHeadMenu(false);
                    setThreadError(false);
                    setConfirmDelete(true);
                  }}
                >
                  Delete this chat
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>
      {lockBanner}
      {confirmDelete && canDeleteThread
        ? createPortal(
            <div className="salon-delete-layer" role="presentation" onClick={() => {
              if (!threadDeleteLockRef.current) setConfirmDelete(false);
            }}>
              <form
                action={removeThread}
                className="salon-delete-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="salon-delete-title"
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !threadDeleteLockRef.current) setConfirmDelete(false);
                }}
              >
                <input type="hidden" name="thread_id" value={threadId} />
                <p className="salon-delete-kicker">Chats</p>
                <h2 id="salon-delete-title">Delete this conversation?</h2>
                <p>Every message with {peerName || "this family"} will be removed. This cannot be brought back.</p>
                {threadError ? <p role="alert">Couldn’t delete the conversation. Try again.</p> : null}
                <div className="salon-delete-actions">
                  <button
                    type="button"
                    className="salon-delete-keep"
                    disabled={deletingThread}
                    onClick={() => setConfirmDelete(false)}
                    autoFocus
                  >
                    Keep chat
                  </button>
                  <button type="submit" className="salon-delete-go" disabled={deletingThread}>
                    {deletingThread ? "Deleting…" : "Delete conversation"}
                  </button>
                </div>
              </form>
            </div>,
            document.body,
          )
        : null}
      {needPlan ? (
        <div className="salon-plan">
          <p>
            {planLapsed
              ? "Your licence has ended. Renew it to send a message. You can still read this chat."
              : "A live licence is required before you can send a message."}
          </p>
          <Link href="/app/plans" className="salon-plan-go">
            {planLapsed ? "Renew licence" : "See plans"}
          </Link>
        </div>
      ) : null}
      <div
        className="salon-stage wa-stage"
        ref={stageRef}
        onScroll={(event) => {
          const stage = event.currentTarget;
          followEnd.current = stage.scrollHeight - stage.scrollTop - stage.clientHeight < 60;
        }}
      >
        <ul className="salon-stream">
          {rows.map((row) => {
            if (row.kind === "day") {
              return (
                <li key={row.key} className="salon-day">
                  {row.label}
                </li>
              );
            }
            if (row.kind === "unread") {
              return (
                <li key="unread" className="salon-unread">
                  New messages
                </li>
              );
            }
            const msg = row.msg;
            const gone = Boolean(msg.deleted_at) || goneIds.includes(msg.id);
            const hit = q && !gone && messageMatchesQuery(msg.body, q);
            const dim = q && !hit;
            const at = parseInstant(msg.created_at);
            const canUseMessageOptions = row.mine && canChangeMessages && !msg.pending && !gone;
            return (
              <li
                key={msg.id}
                className={`salon-row ${row.mine ? "is-mine" : "is-theirs"}${row.tight ? " is-tight" : ""}${gone ? " is-deleted" : ""}${menuId === msg.id ? " is-open" : ""}${hit ? " is-hit" : ""}`}
                style={dim ? { opacity: 0.35 } : undefined}
                onPointerDown={() => startHold(msg, row.mine, gone)}
                onPointerUp={clearHold}
                onPointerCancel={clearHold}
                onPointerLeave={clearHold}
                onContextMenu={(event) => {
                  if (!canUseMessageOptions) return;
                  event.preventDefault();
                  setMenuId(msg.id);
                }}
              >
                <div className="salon-slip">
                  {canUseMessageOptions ? (
                    <div className="salon-msg-tools">
                      <button
                        type="button"
                        className="salon-msg-more"
                        aria-label="Message options"
                        aria-expanded={menuId === msg.id}
                        onClick={() => setMenuId((current) => (current === msg.id ? null : msg.id))}
                      >
                        ⋯
                      </button>
                      {menuId === msg.id ? (
                        <div className="salon-msg-menu" role="menu">
                          {canSend ? (
                            <button type="button" role="menuitem" className="salon-menu-item" disabled={submitting} onClick={() => beginEdit(msg)}>
                              Edit
                            </button>
                          ) : null}
                          <button
                            type="button"
                            role="menuitem"
                            className="salon-menu-item is-danger"
                            disabled={submitting}
                            onClick={() => remove(msg)}
                          >
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  <p>{chatBodyLine(msg.body, gone)}</p>
                  <time>
                    <span>{msg.pending ? "Sending" : at ? formatIstTime(at) : ""}</span>
                    {msg.edited_at && !gone ? <span>edited</span> : null}
                    {row.mine && !msg.pending && !gone ? (
                      <span>
                        {row.showSeen && parseInstant(msg.read_at ?? "")
                          ? `Seen ${formatIstTime(parseInstant(msg.read_at ?? "")!)}`
                          : "Sent"}
                      </span>
                    ) : null}
                  </time>
                </div>
              </li>
            );
          })}
        </ul>
        <div ref={endRef} className="salon-stage-end" aria-hidden />
      </div>
      {/* Prefer closedNote when both would say the same thing (Marriage locked / Closed). */}
      {readOnly && !closedNote && !sendLockBanner ? (
        <p className="salon-readonly">{readOnlyNote || "This chat is read only."}</p>
      ) : null}
      {messagesUnavailable ? (
        <p className="salon-closed" role="status">Couldn’t load the messages. We’ll try again shortly.</p>
      ) : null}
      {error ? <p className="salon-closed" role="alert">{error}</p> : null}
      {lockComposer ? null : (
        <form
          className="salon-composer"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          {editingId ? (
            <button
              type="button"
              className="salon-edit-cancel"
              disabled={submitting}
              onClick={cancelEdit}
            >
              Cancel edit
            </button>
          ) : null}
          <button type="button" className="salon-attach" aria-label="Attach a file" disabled>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M8 12.5 14.2 6.3a3.1 3.1 0 1 1 4.4 4.4l-7.5 7.5a4.4 4.4 0 0 1-6.2-6.2l7-7"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <textarea
            ref={boxRef}
            value={draft}
            onFocus={() => {
              if (followEnd.current && stageRef.current) {
                pinChatStageToEnd(stageRef.current, endRef.current);
              }
              if (typeof window.matchMedia !== "function") return;
              if (!window.matchMedia("(max-width: 820px)").matches) return;
              document.body.classList.add("is-chat-keyboard");
              window.visualViewport?.dispatchEvent(new Event("resize"));
              window.setTimeout(() => {
                if (followEnd.current && stageRef.current) {
                  pinChatStageToEnd(stageRef.current, endRef.current);
                }
              }, 80);
            }}
            onBlur={() => {
              window.setTimeout(() => {
                if (document.activeElement === boxRef.current) return;
                document.body.classList.remove("is-chat-keyboard");
                const root = document.querySelector(".inbox-unified");
                if (root instanceof HTMLElement) {
                  root.style.height = "";
                  root.style.maxHeight = "";
                }
              }, 250);
            }}
            onChange={(event) => {
              if (!sendLockRef.current) setDraft(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Escape" && editingId && !sendLockRef.current) {
                cancelEdit();
                return;
              }
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
            maxLength={4000}
            rows={1}
            disabled={!canSend}
            readOnly={submitting}
            placeholder={
              !canSend
                ? needPlan
                  ? "A live plan is needed to write"
                  : "Sending is closed for now"
                : editingId
                  ? "Edit your note"
                  : "Write a message…"
            }
            aria-label={editingId ? "Edit your note" : "Write a message…"}
          />
          <button
            type="submit"
            className="salon-send"
            aria-label={editingId ? "Save edit" : "Send"}
            disabled={!canSend || submitting || !draft.trim()}
            onPointerDown={(event) => event.preventDefault()}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M4 12h14M12 5l8 7-8 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
      )}
      {/* When typing is locked, always show why — never leave an empty bottom. */}
      {lockComposer
        ? closedNote ??
          (sendLockBanner ? (
            <div className={`salon-closed is-${sendLockBanner.kind}`} role="status">
              <strong>{sendLockBanner.title}</strong>
              <p>{sendLockBanner.body}</p>
            </div>
          ) : null)
        : needPlan
          ? null
          : closedNote}
    </article>
  );
}
