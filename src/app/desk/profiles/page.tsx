import { BrowseProfileView } from "@/app/browse/browse-profile-view";
import { AutoSelect } from "@/app/desk/auto-select";
import { AssignBar } from "@/app/desk/queue-tools";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPeek } from "@/app/desk/people/desk-peek";
import { StaffInboxPreview } from "@/app/desk/people/inbox-preview";
import { MemberDossier } from "@/app/desk/people/member-dossier";
import { ProfileChangeLog } from "@/app/desk/people/profile-change-log";
import { StaffMemberEdit } from "@/app/desk/people/staff-edit";
import { DeskPager } from "@/app/desk/desk-pager";
import { MediaReviewControls, MediaReviewForm } from "@/app/desk/media/review-controls";
import { loadMediaQueue } from "@/app/desk/media/queue";
import { ProfileStatusForm } from "@/app/desk/profiles/profile-status-form";
import { ReviewComment } from "@/app/desk/profiles/review-comment";
import { fetchAdminUserIds } from "@/lib/desk/admin-ids";
import { cachedStaffRoster } from "@/lib/desk/cached";
import { canEditDeskWork, deskClaimHint } from "@/lib/desk/claim";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { canReviewMemberProfile, requireDesk } from "@/lib/desk/access";
import { mediaRejectLabel } from "@/lib/desk/media-review";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { activeContactFlags, contentFlagLabel } from "@/lib/moderation/content-flags";
import { formatIstDate, formatIstDateTime } from "@/lib/time/ist";
import { profileOpenHref } from "@/lib/ui/dismiss";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import Link from "next/link";
const SELECT =
  "id, member_code, subject_full_name, status, is_complete, profile_type, created_by, created_at, updated_at, about, trust_tier, assigned_to";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROFILE_STATUSES = [
  { id: "pending_review", label: "In review" },
  { id: "uploads", label: "Uploads" },
  { id: "draft", label: "Draft" },
  { id: "on_hold", label: "On hold" },
  { id: "active", label: "Live" },
  { id: "hidden", label: "Hidden" },
  { id: "married", label: "Marriage fixed" },
  { id: "banned", label: "Closed" },
] as const;

function mediaKindLabel(kind: string) {
  if (kind === "audio") return "Voice";
  if (kind === "video") return "Video";
  if (kind === "photo") return "Photo";
  return "File";
}

function statusLabel(status: string) {
  if (status === "on_hold") return "On hold";
  if (status === "hidden") return "Hidden";
  if (status === "active") return "Live";
  if (status === "married") return "Marriage fixed";
  if (status === "pending_review") return "Review";
  return status.replace(/_/g, " ");
}

type DeskProfile = {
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
  assigned_to?: string | null;
};

function needsReview(row: DeskProfile) {
  const status = String(row.status ?? "draft");
  return status === "pending_review" || (Boolean(row.is_complete) && status === "draft");
}

function ProfileDeskRow({
  row,
  previewHref,
  handler,
  meId,
  staff,
  admin,
}: {
  row: DeskProfile;
  previewHref: string;
  handler: string;
  meId: string | null;
  staff: { id: string; label: string }[];
  admin: boolean;
}) {
  const status = String(row.status ?? "draft");
  const review = needsReview(row);
  const flags = review ? activeContactFlags(typeof row.about === "string" ? row.about : "") : [];
  const editable = canEditDeskWork(row.assigned_to, meId);
  const claimHint = deskClaimHint(row.assigned_to, meId);
  return (
    <li className={`${cardClass} card-3d desk-ticket-row desk-profile-row`}>
      <div className="desk-profile-identity">
        <span className="desk-ticket-name" title={row.subject_full_name || "Unnamed"}>
          {row.subject_full_name || "Unnamed"}
        </span>
        <span className="desk-profile-sub">
          <span className={`desk-pill ${status === "active" ? "is-done" : review ? "is-new" : status === "on_hold" ? "is-hold" : "is-new"}`}>
            {statusLabel(review ? "pending_review" : status)}
          </span>
          <span className="desk-ticket-meta">
            {row.profile_type === "vadhu" ? "Bride" : row.profile_type === "vara" ? "Groom" : "Profile"}
            {row.created_at ? ` · ${formatIstDate(new Date(String(row.created_at)))}` : ""}
          </span>
        </span>
        {flags.length ? (
          <span className="desk-ticket-flags">{flags.map((flag) => contentFlagLabel(flag)).join(" · ")}</span>
        ) : null}
      </div>
      {admin ? null : <span className="desk-pill is-hold desk-profile-handler">{handler}</span>}
      <div className="desk-profile-toolbar">
        {admin || !row.assigned_to ? (
          <AssignBar
            kind="profile"
            id={row.id}
            assignedTo={row.assigned_to}
            meId={meId}
            status={status}
            staff={staff}
            admin={admin}
          />
        ) : null}
        <ProfileStatusForm key={row.updated_at} locked={!editable} hint={claimHint}>
          <input type="hidden" name="id" value={row.id} />
          <input type="hidden" name="version" value={row.updated_at} />
          <label className="desk-review-note">
            <span className="sr-only">Comment for the member</span>
            <ReviewComment inputClass={inputClass} />
          </label>
          <label className="desk-review-status">
            <span className="sr-only">Status</span>
            <select name="status" defaultValue={PROFILE_STATUSES.some((item) => item.id === status) ? status : "pending_review"} className={inputClass} aria-label="Status">
              {PROFILE_STATUSES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </ProfileStatusForm>
        <Link href={previewHref} prefetch={false} scroll={false} className={`${btnGhost} btn-3d-sm`}>
          Member file
        </Link>
      </div>
    </li>
  );
}

function excludeAdmins<T>(query: T, adminIds: Set<string>): T {
  if (!adminIds.size) return query;
  return (query as T & { not: (col: string, op: string, value: string) => T }).not(
    "created_by",
    "in",
    `(${[...adminIds].join(",")})`,
  );
}

export default async function DeskProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    page?: string;
    status?: string;
    sort?: string;
    open?: string;
    peek?: string;
    thread?: string;
    tab?: string;
    section?: string;
    view?: string;
    saved?: string;
    error?: string;
    cpage?: string;
    after?: string;
    before?: string;
  }>;
}) {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return null;
  const params = await searchParams;
  const { q: rawQ, page: rawPage, status: statusRaw, sort: sortRaw, open, peek, thread, tab, section, view, saved, error, cpage } =
    params;
  const status = PROFILE_STATUSES.some((item) => item.id === statusRaw) ? String(statusRaw) : "pending_review";
  const uploads = status === "uploads";
  const oldest = sortRaw !== "newest";
  const sort = oldest ? "oldest" : "newest";
  const q = String(rawQ ?? "").trim().slice(0, 100);
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;

  if (uploads) {
    const queue = await loadMediaQueue(db, params);
    return (
      <section className="desk-panel">
        <DeskLane kind="queue" />
        <header className="desk-panel-head">
          <div>
            <p className="browse-kicker">Review</p>
            <h2>Uploads</h2>
          </div>
          <p>{queue.loaded ? `${queue.rows.length} pending on this page` : "Not loaded"}</p>
        </header>
        <DeskFilterForm className="desk-id-search" action="/desk/profiles">
          <AutoSelect name="status" label="Status" value={status} options={[...PROFILE_STATUSES]} />
        </DeskFilterForm>
        <MediaReviewControls>
          {!queue.loaded ? (
            <p className="desk-empty" role="alert">Could not load the media queue. Refresh to try again.</p>
          ) : queue.rows.length ? (
            <>
              <ul className="desk-media-grid">
                {queue.rows.map((row) => (
                  <li key={row.id} className={`${cardClass} desk-media-card`}>
                    <p className="desk-media-change">
                      {mediaKindLabel(row.kind)}{row.profile.status === "on_hold" ? " · Profile on hold" : ""}
                    </p>
                    <p className="desk-ticket-name">{row.profile.subject_full_name || "Unnamed"}</p>
                    <p className="desk-ticket-meta">
                      {row.profile.member_code || row.profile_id} · {formatIstDateTime(row.created_at)}
                    </p>
                    {row.review_reason ? <p className="desk-ticket-flags">{mediaRejectLabel(row.review_reason)}</p> : null}
                    <MediaReviewForm id={row.id} kind={row.kind} />
                    <Link href={profileOpenHref(row.profile_id, "desk")} className="desk-media-preview">
                      Open profile
                    </Link>
                  </li>
                ))}
              </ul>
              {queue.previous || queue.next ? (
                <nav className="desk-media-actions" aria-label="Upload queue pages">
                  {queue.previous ? <Link className={btnGhost} href={queue.previous} scroll={false}>Previous page</Link> : null}
                  {queue.next ? <Link className={btnGhost} href={queue.next} scroll={false}>Next page</Link> : null}
                </nav>
              ) : null}
            </>
          ) : (
            <p className="desk-empty">
              {queue.hasCursor ? <>None waiting on this page. <Link href="/desk/profiles?status=uploads" scroll={false}>Back to the first page</Link></> : "None waiting."}
            </p>
          )}
        </MediaReviewControls>
      </section>
    );
  }

  const [adminIds, roster] = await Promise.all([
    desk.admin ? new Set<string>() : fetchAdminUserIds(db as never),
    cachedStaffRoster().catch(() => [] as { id: string; email?: string | null; display_name?: string | null }[]),
  ]);
  const staffNames = new Map(roster.map((row) => [row.id, staffOptionLabel(row)]));
  const staffOptions = roster.map((person) => ({ id: person.id, label: staffOptionLabel(person) }));

  let shown: DeskProfile[] = [];
  let total = 0;
  let listFailed = false;

  if (q) {
    const code = q.toUpperCase().replace(/[^A-Z0-9-]/g, "");
    const compact = code.replace(/[^A-Z0-9]/g, "");
    const digits = compact.replace(/\D/g, "");
    const shaped = compact.match(/^MC([A-Z]{2})([FMX])(\d+)$/);
    const byId = UUID.test(q);
    const search = byId
      ? db.from("profiles").select(SELECT, { count: "exact" }).eq("status", status).eq("id", q)
      : db
          .from("profiles")
          .select(SELECT, { count: "exact" })
          .eq("status", status)
          .or(
            [
              `member_code.ilike.%${code}%`,
              shaped ? `member_code.ilike.%MC-${shaped[1]}-${shaped[2]}-${shaped[3]}%` : "",
              digits.length >= 4 ? `member_code.ilike.%${digits}%` : "",
            ]
              .filter(Boolean)
              .join(","),
          );
    const result = code ? await excludeAdmins(search.order("created_at", { ascending: oldest }).order("id", { ascending: oldest }).range(from, to), adminIds)
      : { data: [], count: 0, error: null };
    shown = ((result.data ?? []) as DeskProfile[]).filter((row) => desk.admin || !adminIds.has(String(row.created_by)));
    total = result.count ?? shown.length;
    listFailed = Boolean(result.error);
  } else {
    const result = await excludeAdmins(
      db.from("profiles").select(SELECT, { count: "exact" }).eq("status", status).order("created_at", { ascending: oldest }).order("id", { ascending: oldest }).range(from, to),
      adminIds,
    );
    shown = (result.data ?? []) as DeskProfile[];
    total = result.count ?? shown.length;
    listFailed = Boolean(result.error);
  }

  return (
    <section className="desk-panel">
      <DeskLane kind="queue" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Review</p>
          <h2>Queue</h2>
        </div>
        {listFailed ? null : <p>
          {total} {total === 1 ? "profile" : "profiles"}{" "}
          {(PROFILE_STATUSES.find((item) => item.id === status)?.label ?? "In review").toLowerCase()}
        </p>}
      </header>
      <DeskFilterForm className="desk-id-search" action="/desk/profiles">
        <label className="sr-only" htmlFor="desk-profile-id">
          Member ID
        </label>
        <input
          id="desk-profile-id"
          className={inputClass}
          name="q"
          defaultValue={q}
          placeholder="Member ID or part of an ID"
          autoComplete="off"
        />
        <AutoSelect name="status" label="Status" value={status} options={[...PROFILE_STATUSES]} />
        <AutoSelect
          name="sort"
          label="Sort"
          value={sort}
          options={[
            { id: "oldest", label: "Oldest" },
            { id: "newest", label: "Newest" },
          ]}
        />
        <button className={btnPrimary} type="submit">
          Find
        </button>
        {q ? (
          <Link href={`/desk/profiles?status=${status}&sort=${sort}`} className={btnGhost} scroll={false}>
            Clear
          </Link>
        ) : null}
      </DeskFilterForm>
      {listFailed ? <p className="desk-empty" role="status">Could not load the review queue. Refresh to try again.</p> : shown.length ? (
        <>
          <ul className="desk-ticket-list">
            {shown.map((row) => (
              <ProfileDeskRow
                key={row.id}
                row={row}
                handler={row.assigned_to ? staffNames.get(String(row.assigned_to)) || "Staff" : "Unassigned"}
                meId={desk.me?.id ?? null}
                staff={staffOptions}
                admin={desk.admin}
                previewHref={`/desk/profiles?${new URLSearchParams({ status, sort, ...(q ? { q } : {}), ...(page > 1 ? { page: String(page) } : {}), open: row.id }).toString()}`}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="desk-empty">{q ? "No profile for that ID." : "None in this status."}</p>
      )}
      {!listFailed ? <DeskPager path="/desk/profiles" page={page} count={total} extra={{ status, sort, ...(q ? { q } : {}) }} /> : null}
      {open ? (
        <ReviewFile
          db={db}
          desk={desk}
          open={open}
          peek={peek}
          thread={thread}
          tab={tab}
          section={section}
          view={view}
          saved={saved}
          error={error}
          cpage={cpage}
          listHref={`/desk/profiles?${new URLSearchParams({ status, sort, ...(q ? { q } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString()}`}
          fileHref={`/desk/profiles?${new URLSearchParams({
            status,
            sort,
            ...(q ? { q } : {}),
            ...(page > 1 ? { page: String(page) } : {}),
            open,
          }).toString()}`}
        />
      ) : null}
    </section>
  );
}

async function ReviewFile({
  db,
  desk,
  open,
  peek,
  thread,
  tab,
  section,
  view,
  saved,
  error,
  cpage,
  listHref,
  fileHref,
}: {
  db: NonNullable<ReturnType<typeof createServiceClient>>;
  desk: { me: Parameters<typeof canReviewMemberProfile>[0] };
  open: string;
  peek?: string;
  thread?: string;
  tab?: string;
  section?: string;
  view?: string;
  saved?: string;
  error?: string;
  cpage?: string;
  listHref: string;
  fileHref: string;
}) {
  const { data: ownerRow } = await db.from("profiles").select("created_by").eq("id", open).maybeSingle();
  const ownerId = String(ownerRow?.created_by ?? "");
  const { data: owner } = ownerId
    ? await db.from("app_users").select("id, role").eq("id", ownerId).maybeSingle()
    : { data: null };
  const blocked = !canReviewMemberProfile(desk.me, owner);
  const inspectId = view && UUID.test(view) ? view : "";
  let inspectBlocked = false;
  if (inspectId && inspectId !== open) {
    const { data: viewRow } = await db.from("profiles").select("created_by").eq("id", inspectId).maybeSingle();
    const viewOwnerId = String(viewRow?.created_by ?? "");
    const { data: viewOwner } = viewOwnerId
      ? await db.from("app_users").select("id, role").eq("id", viewOwnerId).maybeSingle()
      : { data: null };
    inspectBlocked = !canReviewMemberProfile(desk.me, viewOwner);
  }
  const inboxHref = `${fileHref}&peek=inbox${tab ? `&tab=${encodeURIComponent(tab)}` : ""}${thread ? `&thread=${encodeURIComponent(thread)}` : ""}${section ? `&section=${encodeURIComponent(section)}` : ""}`;
  const profileCloseHref = inspectId ? inboxHref : fileHref;
  const sealed = <p className="desk-empty">Admin profile.</p>;
  if (blocked) {
    return (
      <DeskPeek title="Not available" kicker="Admin profile" closeHref={listHref} wide>
        {sealed}
      </DeskPeek>
    );
  }
  if (!peek) {
    return (
      <DeskPeek title="Member file" kicker="Staff" closeHref={listHref} wide>
        <MemberDossier db={db} id={open} fileHref={fileHref} />
      </DeskPeek>
    );
  }
  if (peek === "profile") {
    return (
      <DeskPeek
        title={inspectBlocked ? "Not available" : inspectId && inspectId !== open ? "Other profile" : "Profile"}
        kicker={inspectBlocked ? "Admin profile" : "Profile"}
        closeHref={profileCloseHref}
        wide
      >
        {inspectBlocked ? (
          sealed
        ) : (
          <BrowseProfileView
            params={Promise.resolve({ id: inspectId || open })}
            searchParams={Promise.resolve({ from: "desk", preview: "1" })}
          />
        )}
      </DeskPeek>
    );
  }
  if (peek === "changes") {
    return (
      <DeskPeek title="Change log" kicker="Before and after" closeHref={fileHref} wide>
        <ProfileChangeLog profileId={open} pageRaw={cpage} />
      </DeskPeek>
    );
  }
  if (peek === "inbox") {
    return (
      <DeskPeek title="Inbox" kicker="Read only" closeHref={fileHref} wide>
        <StaffInboxPreview db={db} profileId={open} ownerId={ownerId} tab={tab} threadId={thread} section={section} baseHref={fileHref} />
      </DeskPeek>
    );
  }
  if (peek === "edit") {
    return (
      <DeskPeek title="Edit biodata" kicker="Staff" closeHref={fileHref} wide>
        <StaffMemberEdit id={open} fileHref={fileHref} section={section} saved={saved === "1"} error={error} />
      </DeskPeek>
    );
  }
  return null;
}
