"use client";

import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AssignBar } from "@/app/desk/queue-tools";
import { ReviewComment } from "@/app/desk/profiles/review-comment";
import { setProfileStatus } from "@/app/desk/profiles/actions";
import { useTicketDialog } from "@/lib/desk/ticket-dialog";
import { canEditDeskWork, deskClaimHint } from "@/lib/desk/claim";
import { activeContactFlags, contentFlagLabel } from "@/lib/moderation/content-flags";
import { formatIstDate, formatIstDateTime } from "@/lib/time/ist";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";

const subscribeToMount = () => () => {};
const mountedClient = () => true;
const mountedServer = () => false;

export const PROFILE_REVIEW_STATUSES = [
  { id: "pending_review", label: "In review" },
  { id: "uploads", label: "Uploads" },
  { id: "draft", label: "Draft" },
  { id: "on_hold", label: "On hold" },
  { id: "active", label: "Live" },
  { id: "hidden", label: "Hidden" },
  { id: "married", label: "Marriage fixed" },
  { id: "banned", label: "Closed" },
] as const;

export type DeskProfileRow = {
  id: string;
  member_code?: string | null;
  subject_full_name?: string | null;
  status?: string | null;
  is_complete?: boolean | null;
  profile_type?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  updated_at: string;
  about?: string | null;
  trust_tier?: string | null;
  trust_review_note?: string | null;
  current_city?: string | null;
  current_state?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
};

function needsReview(row: DeskProfileRow) {
  const status = String(row.status ?? "draft");
  return status === "pending_review" || (Boolean(row.is_complete) && status === "draft");
}

function statusLabel(status: string) {
  if (status === "on_hold") return "On hold";
  if (status === "hidden") return "Hidden";
  if (status === "active") return "Live";
  if (status === "married") return "Marriage fixed";
  if (status === "pending_review") return "In review";
  if (status === "banned") return "Closed";
  return status.replace(/_/g, " ");
}

function statusClass(status: string, review: boolean) {
  if (status === "active") return "is-done";
  if (status === "on_hold") return "is-hold";
  if (review || status === "pending_review" || status === "draft") return "is-new";
  return "is-hold";
}

function kindLabel(type: string | null | undefined) {
  if (type === "vadhu") return "Bride";
  if (type === "vara") return "Groom";
  return "Profile";
}

function ProfileWorkForm({
  profile,
  assignedTo,
  meId,
}: {
  profile: DeskProfileRow;
  assignedTo: string | null;
  meId: string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const editable = canEditDeskWork(assignedTo, meId);
  const claimHint = deskClaimHint(assignedTo, meId);
  const locked = !editable || phase === "saving";
  const status = String(profile.status ?? "pending_review");
  const note = String(profile.trust_review_note ?? "").trim();

  async function save() {
    const form = formRef.current;
    if (!form || phase === "saving" || !editable) return;
    setPhase("saving");
    setMessage(null);
    try {
      const result = await setProfileStatus(null, new FormData(form));
      if (result !== "Profile decision saved.") {
        setPhase("error");
        setMessage(result);
        if (/changed|refresh/i.test(result)) router.refresh();
        return;
      }
      const comment = form.elements.namedItem("review_comment");
      if (comment instanceof HTMLTextAreaElement) comment.value = "";
      setPhase("saved");
      setMessage("Saved.");
      router.refresh();
    } catch {
      setPhase("error");
      setMessage("Could not save. Try again.");
    }
  }

  return (
    <form
      ref={formRef}
      className={`${cardClass} card-3d desk-case desk-ticket-work-form`}
      onChange={() => {
        if (phase !== "saving") {
          setPhase("idle");
          setMessage(null);
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <input type="hidden" name="id" value={profile.id} />
      <input type="hidden" name="version" value={profile.updated_at} />
      {note ? (
        <div className="desk-ticket-note-trail" aria-label="Latest review comment">
          <p className="desk-ticket-meta">Latest comment for the member</p>
          <p className="desk-case-body">{note}</p>
        </div>
      ) : (
        <p className="desk-ticket-meta">No review comment yet.</p>
      )}
      <label className="desk-ticket-note-label">
        Status
        <select
          name="status"
          className={inputClass}
          aria-label="Profile status"
          defaultValue={PROFILE_REVIEW_STATUSES.some((item) => item.id === status) ? status : "pending_review"}
          disabled={locked}
        >
          {PROFILE_REVIEW_STATUSES.filter((item) => item.id !== "uploads").map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="desk-ticket-note-label">
        Comment for the member
        <ReviewComment inputClass={inputClass} rows={4} readOnly={locked} />
      </label>
      <button type="submit" className={btnPrimary} disabled={locked} aria-busy={phase === "saving"}>
        {phase === "saving" ? "Saving…" : phase === "saved" ? "Saved" : "Save"}
      </button>
      {claimHint ? <p className="desk-save-state" role="status">{claimHint}</p> : null}
      {phase === "saving" ? <p className="desk-save-state" role="status">Saving profile decision.</p> : null}
      {message ? <p className="desk-save-state" role="status">{message}</p> : null}
    </form>
  );
}

export function ProfileReviewBoard({
  profiles,
  extra,
  staff = [],
  meLabel = "Staff",
  meId = null,
  admin = false,
  children,
}: {
  profiles: DeskProfileRow[];
  extra?: DeskProfileRow | null;
  staff?: { id: string; label: string }[];
  meLabel?: string;
  meId?: string | null;
  admin?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname() ?? "/desk/profiles";
  const params = useSearchParams();
  const mounted = useSyncExternalStore(subscribeToMount, mountedClient, mountedServer);
  const [opening, startOpening] = useTransition();
  const [handlers, setHandlers] = useState<Record<string, { id: string; label: string }>>({});
  const openId = params.get("open");
  const peek = params.get("peek");
  const profile = !peek && extra?.id === openId ? extra : null;

  function rememberHandler(rowId: string, assigneeId?: string, label?: string) {
    if (!assigneeId) return;
    setHandlers((current) => ({
      ...current,
      [rowId]: { id: assigneeId, label: label || staff.find((person) => person.id === assigneeId)?.label || meLabel },
    }));
  }
  function handlerName(row: DeskProfileRow) {
    return handlers[row.id]?.label || row.assigned_name || staff.find((person) => person.id === row.assigned_to)?.label || "Unassigned";
  }
  function handlerId(row: DeskProfileRow) {
    return row.assigned_to ? String(row.assigned_to) : handlers[row.id]?.id ?? null;
  }

  function close() {
    const q = new URLSearchParams(params.toString());
    q.delete("open");
    q.delete("peek");
    q.delete("thread");
    q.delete("tab");
    q.delete("section");
    q.delete("view");
    q.delete("saved");
    q.delete("error");
    q.delete("cpage");
    const next = q.toString();
    router.replace(next ? `${path}?${next}` : path, { scroll: false });
  }

  function open(id: string) {
    const q = new URLSearchParams(params.toString());
    q.set("open", id);
    q.delete("peek");
    startOpening(() => router.replace(`${path}?${q.toString()}`, { scroll: false }));
  }

  function fileHref(id: string) {
    const q = new URLSearchParams(params.toString());
    q.set("open", id);
    q.set("peek", "file");
    return `${path}?${q.toString()}`;
  }

  const dialogRef = useTicketDialog(mounted ? profile?.id ?? null : null, close);
  const review = profile ? needsReview(profile) : false;
  const flags = profile && review ? activeContactFlags(typeof profile.about === "string" ? profile.about : "") : [];
  const place = profile ? [profile.current_city, profile.current_state].filter(Boolean).join(", ") : "";

  const dialog =
    profile && mounted
      ? createPortal(
          <div className="desk-ticket-layer" role="presentation" onClick={close}>
            <div
              ref={dialogRef}
              tabIndex={-1}
              className="desk-ticket-modal card-3d"
              role="dialog"
              aria-modal="true"
              aria-labelledby="desk-profile-review-title"
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <header className="desk-ticket-modal-head">
                <div>
                  <p className="browse-kicker">Profile review</p>
                  <h2 id="desk-profile-review-title">{profile.subject_full_name || "Unnamed"}</h2>
                  <p className="desk-ticket-meta">
                    {kindLabel(profile.profile_type)}
                    {profile.created_at ? ` · ${formatIstDateTime(String(profile.created_at))}` : ""}
                  </p>
                </div>
                <div className="help-request-head-actions">
                  <span className={`desk-pill ${statusClass(String(profile.status ?? ""), review)}`}>
                    {statusLabel(review ? "pending_review" : String(profile.status ?? "draft"))}
                  </span>
                  <button type="button" className="help-request-x" aria-label="Close" data-dialog-close onClick={close}>
                    ×
                  </button>
                </div>
              </header>

              <div className="desk-ticket-modal-grid">
                <article className={`${cardClass} card-3d desk-case`}>
                  <dl className="desk-ticket-facts">
                    <div>
                      <dt>Member ID</dt>
                      <dd>{profile.member_code || "—"}</dd>
                    </div>
                    <div>
                      <dt>Handling</dt>
                      <dd className="desk-case-handle">
                        {admin ? null : <span>{handlerName(profile)}</span>}
                        {admin || !handlerId(profile) ? (
                          <AssignBar
                            kind="profile"
                            id={profile.id}
                            assignedTo={handlerId(profile)}
                            meId={meId}
                            status={profile.status}
                            staff={staff}
                            admin={admin}
                            onTaken={(assigneeId, label) => rememberHandler(profile.id, assigneeId, label)}
                          />
                        ) : null}
                      </dd>
                    </div>
                    <div>
                      <dt>Place</dt>
                      <dd>{place || "—"}</dd>
                    </div>
                    <div>
                      <dt>Trust</dt>
                      <dd>{profile.trust_tier ? String(profile.trust_tier).replace(/_/g, " ") : "—"}</dd>
                    </div>
                    {flags.length ? (
                      <div className="desk-ticket-field-wide">
                        <dt>Flags</dt>
                        <dd className="desk-ticket-flags">{flags.map((flag) => contentFlagLabel(flag)).join(" · ")}</dd>
                      </div>
                    ) : null}
                    <div className="desk-ticket-field-wide">
                      <dt>Member file</dt>
                      <dd>
                        <Link href={fileHref(profile.id)} prefetch={false} scroll={false} className={btnGhost}>
                          Open member file
                        </Link>
                      </dd>
                    </div>
                  </dl>
                </article>

                <ProfileWorkForm
                  key={`${profile.id}-${handlerId(profile) || "none"}-${profile.updated_at}`}
                  profile={profile}
                  assignedTo={handlerId(profile)}
                  meId={meId}
                />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {opening ? <p className="desk-save-state" role="status">Opening profile…</p> : null}
      <ul className="desk-ticket-list">
        {profiles.map((row) => {
          const reviewRow = needsReview(row);
          const status = String(row.status ?? "draft");
          return (
            <li key={row.id} className={`${cardClass} card-3d desk-ticket-row desk-case-line`}>
              <button type="button" className="desk-ticket-hit" aria-haspopup="dialog" onClick={() => open(row.id)}>
                <span className="desk-ticket-name">{row.subject_full_name || "Unnamed"}</span>
                <span className={`desk-pill ${statusClass(status, reviewRow)}`}>
                  {statusLabel(reviewRow ? "pending_review" : status)}
                </span>
                <span className="desk-ticket-meta">
                  {kindLabel(row.profile_type)}
                  {row.created_at ? ` · ${formatIstDate(new Date(String(row.created_at)))}` : ""}
                </span>
              </button>
              <span className="desk-case-claim">
                {admin || !handlerId(row) ? (
                  <AssignBar
                    kind="profile"
                    id={row.id}
                    assignedTo={handlerId(row)}
                    meId={meId}
                    status={row.status}
                    staff={staff}
                    admin={admin}
                    onTaken={(assigneeId, label) => rememberHandler(row.id, assigneeId, label)}
                  />
                ) : (
                  <span className="desk-pill is-hold">{handlerName(row)}</span>
                )}
              </span>
              <button type="button" className="desk-ticket-open" aria-haspopup="dialog" onClick={() => open(row.id)}>
                View
              </button>
            </li>
          );
        })}
      </ul>
      {children}
      {dialog}
    </>
  );
}
