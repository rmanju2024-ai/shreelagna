import { BrowseProfileView } from "@/app/browse/browse-profile-view";
import { AutoSelect } from "@/app/desk/auto-select";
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
import { ProfileReviewBoard } from "@/app/desk/profiles/profile-review-board";
import { fetchAdminUserIds, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { cachedStaffRoster } from "@/lib/desk/cached";
import {
  PROFILE_REVIEW_STATUSES,
  sanitizeDeskProfileRow,
  type DeskProfileRow,
} from "@/lib/desk/profile-review-statuses";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import { canReviewMemberProfile, requireDesk } from "@/lib/desk/access";
import { mediaRejectLabel } from "@/lib/desk/media-review";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { profileOpenHref } from "@/lib/ui/dismiss";
import { isNextNavigationError } from "@/lib/next/navigation-error";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import Link from "next/link";
import { Suspense } from "react";

const SELECT =
  "id, member_code, subject_full_name, status, is_complete, profile_type, created_by, created_at, updated_at, about, trust_tier, trust_review_note, current_city, current_state, assigned_to";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mediaKindLabel(kind: string) {
  if (kind === "audio") return "Voice";
  if (kind === "video") return "Video";
  if (kind === "photo") return "Photo";
  return "File";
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
  try {
    return await renderDeskProfiles(searchParams);
  } catch (error) {
    if (isNextNavigationError(error)) throw error;
    console.error("Desk profiles page failed", error);
    const message = error instanceof Error ? error.message : "Could not load the review queue.";
    return (
      <section className="desk-panel">
        <header className="desk-panel-head">
          <div>
            <p className="browse-kicker">Review</p>
            <h2>Queue</h2>
          </div>
        </header>
        <p className="desk-empty" role="alert">
          {message}
        </p>
        <div className="desk-media-actions">
          <Link className={btnPrimary} href="/desk/profiles" scroll={false}>
            Open Queue
          </Link>
          <Link className={btnGhost} href="/desk/tickets" scroll={false}>
            Open Cases
          </Link>
        </div>
      </section>
    );
  }
}

async function renderDeskProfiles(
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
  }>,
) {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return null;
  const params = await searchParams;
  const { q: rawQ, page: rawPage, status: statusRaw, sort: sortRaw, open, peek, thread, tab, section, view, saved, error, cpage } =
    params;
  const status = PROFILE_REVIEW_STATUSES.some((item) => item.id === statusRaw) ? String(statusRaw) : "pending_review";
  const uploads = status === "uploads";
  const oldest = sortRaw !== "newest";
  const sort = oldest ? "oldest" : "newest";
  const q = String(rawQ ?? "").trim().slice(0, 100);
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  let db: NonNullable<ReturnType<typeof createServiceClient>> | typeof desk.supabase = desk.supabase;
  try {
    db = createServiceClient() ?? desk.supabase;
  } catch (error) {
    console.error("Desk service client failed", error);
    db = desk.supabase;
  }

  if (uploads) {
    let queue: Awaited<ReturnType<typeof loadMediaQueue>> = { loaded: false };
    try {
      queue = await loadMediaQueue(db, params);
    } catch (error) {
      console.error("Desk uploads queue failed", error);
      queue = { loaded: false };
    }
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
          <AutoSelect name="status" label="Status" value={status} options={[...PROFILE_REVIEW_STATUSES]} />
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

  let adminIds = new Set<string>();
  let roster: { id: string; email?: string | null; display_name?: string | null }[] = [];
  let extraRaw: DeskProfileRow | null = null;
  let shown: DeskProfileRow[] = [];
  let total = 0;
  let listFailed = false;

  try {
    const [nextAdminIds, nextRoster, extraResult] = await Promise.all([
      desk.admin ? Promise.resolve(new Set<string>()) : fetchAdminUserIds(db as never),
      cachedStaffRoster().catch(() => [] as { id: string; email?: string | null; display_name?: string | null }[]),
      open && UUID.test(open)
        ? db.from("profiles").select(SELECT).eq("id", open).maybeSingle()
        : Promise.resolve({ data: null as DeskProfileRow | null }),
    ]);
    roster = nextRoster;
    extraRaw = (extraResult.data ?? null) as DeskProfileRow | null;

    if (staffAdminFilterFailed(nextAdminIds, desk.admin)) {
      listFailed = true;
    } else {
      adminIds = nextAdminIds instanceof Set ? nextAdminIds : new Set();
    }

    if (!listFailed && q) {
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
      const result = code
        ? await excludeAdmins(
            search.order("created_at", { ascending: oldest }).order("id", { ascending: oldest }).range(from, to),
            adminIds,
          )
        : { data: [], count: 0, error: null };
      shown = ((result.data ?? []) as DeskProfileRow[]).filter(
        (row) => desk.admin || !adminIds.has(String(row.created_by)),
      );
      total = result.count ?? shown.length;
      listFailed = Boolean(result.error);
    } else if (!listFailed) {
      const result = await excludeAdmins(
        db
          .from("profiles")
          .select(SELECT, { count: "exact" })
          .eq("status", status)
          .order("created_at", { ascending: oldest })
          .order("id", { ascending: oldest })
          .range(from, to),
        adminIds,
      );
      shown = (result.data ?? []) as DeskProfileRow[];
      total = result.count ?? shown.length;
      listFailed = Boolean(result.error);
    }
  } catch (error) {
    console.error("Desk queue failed", error);
    listFailed = true;
    adminIds = adminIds instanceof Set ? adminIds : new Set();
    roster = Array.isArray(roster) ? roster : [];
  }

  const safeRoster = Array.isArray(roster) ? roster : [];
  const safeAdminIds = adminIds instanceof Set ? adminIds : new Set<string>();
  const staffNames = new Map(safeRoster.map((row) => [row.id, staffOptionLabel(row)]));
  const staffOptions = safeRoster.map((person) => ({ id: person.id, label: staffOptionLabel(person) }));
  const extra =
    extraRaw && (desk.admin || !safeAdminIds.has(String(extraRaw.created_by)))
      ? sanitizeDeskProfileRow({
          ...extraRaw,
          assigned_name: extraRaw.assigned_to ? staffNames.get(String(extraRaw.assigned_to)) || "Staff" : null,
        })
      : null;

  const clientProfiles = shown.map((row) =>
    sanitizeDeskProfileRow({
      ...row,
      assigned_name: row.assigned_to ? staffNames.get(String(row.assigned_to)) || "Staff" : null,
    }),
  );

  const listHref = `/desk/profiles?${new URLSearchParams({ status, sort, ...(q ? { q } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString()}`;
  const fileHref = open
    ? `/desk/profiles?${new URLSearchParams({
        status,
        sort,
        ...(q ? { q } : {}),
        ...(page > 1 ? { page: String(page) } : {}),
        open,
      }).toString()}`
    : listHref;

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
          {(PROFILE_REVIEW_STATUSES.find((item) => item.id === status)?.label ?? "In review").toLowerCase()}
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
        <AutoSelect name="status" label="Status" value={status} options={[...PROFILE_REVIEW_STATUSES]} />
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
      {listFailed ? <p className="desk-empty" role="status">Could not load the review queue. Refresh to try again.</p> : null}
      {open && !peek && !extra ? <p className="desk-empty" role="status">Could not open this profile. Try again.</p> : null}
      {!listFailed && (clientProfiles.length || extra) ? (
        <Suspense fallback={<p className="desk-empty">Opening profiles…</p>}>
          <ProfileReviewBoard
            profiles={clientProfiles}
            extra={extra}
            staff={staffOptions}
            meLabel={desk.me ? staffOptionLabel(desk.me) : "Staff"}
            meId={desk.me?.id ?? null}
            admin={desk.admin}
          >
            <DeskPager path="/desk/profiles" page={page} count={total} extra={{ status, sort, ...(q ? { q } : {}) }} />
          </ProfileReviewBoard>
        </Suspense>
      ) : !listFailed ? (
        <>
          <p className="desk-empty">{q ? "No profile for that ID." : "None in this status."}</p>
          <DeskPager path="/desk/profiles" page={page} count={total} extra={{ status, sort, ...(q ? { q } : {}) }} />
        </>
      ) : null}
      {open && peek ? (
        <ReviewFileShell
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
          listHref={listHref}
          fileHref={fileHref}
        />
      ) : null}
    </section>
  );
}

async function ReviewFileShell(props: Parameters<typeof ReviewFile>[0]) {
  try {
    return await ReviewFile(props);
  } catch (error) {
    console.error("Desk profile file failed", error);
    return (
      <DeskPeek title="Member file" kicker="Staff" closeHref={props.listHref} wide>
        <p className="desk-empty" role="status">Could not open this member file. Close and try again.</p>
      </DeskPeek>
    );
  }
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
  const profileCloseHref = inspectId ? inboxHref : `${fileHref}&peek=file`;
  const sealed = <p className="desk-empty">Admin profile.</p>;
  if (blocked) {
    return (
      <DeskPeek title="Not available" kicker="Admin profile" closeHref={listHref} wide>
        {sealed}
      </DeskPeek>
    );
  }
  if (peek === "file") {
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
      <DeskPeek title="Change log" kicker="Before and after" closeHref={`${fileHref}&peek=file`} wide>
        <ProfileChangeLog profileId={open} pageRaw={cpage} />
      </DeskPeek>
    );
  }
  if (peek === "inbox") {
    return (
      <DeskPeek title="Inbox" kicker="Read only" closeHref={`${fileHref}&peek=file`} wide>
        <StaffInboxPreview db={db} profileId={open} ownerId={ownerId} tab={tab} threadId={thread} section={section} baseHref={fileHref} />
      </DeskPeek>
    );
  }
  if (peek === "edit") {
    return (
      <DeskPeek title="Edit biodata" kicker="Staff" closeHref={`${fileHref}&peek=file`} wide>
        <StaffMemberEdit id={open} fileHref={fileHref} section={section} saved={saved === "1"} error={error} />
      </DeskPeek>
    );
  }
  return null;
}
