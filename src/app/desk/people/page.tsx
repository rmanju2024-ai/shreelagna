import { BrowseProfileView } from "@/app/browse/browse-profile-view";
import { DeskPager } from "@/app/desk/desk-pager";
import { DeskPeek } from "@/app/desk/people/desk-peek";
import { StaffInboxPreview } from "@/app/desk/people/inbox-preview";
import { MemberDossier } from "@/app/desk/people/member-dossier";
import { ProfileChangeLog } from "@/app/desk/people/profile-change-log";
import { StaffMemberEdit } from "@/app/desk/people/staff-edit";
import { canReviewMemberProfile, requireDesk } from "@/lib/desk/access";
import { fetchAdminUserIds, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { parsePeopleSort, peopleSortSpec } from "@/lib/desk/people-sort";
import { PeopleToolbar } from "@/app/desk/people/people-toolbar";
import { isMemberCode, memberCodeLookup } from "@/lib/profile/member-code";
import { pickPrimaryPhotoMap, publicMediaUrl, type PrimaryPhotoRow } from "@/lib/match/inbox-card";
import { createServiceClient } from "@/lib/supabase/server";
import Image from "next/image";
import Link from "next/link";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HIT_COLS =
  "id, member_code, subject_full_name, status, profile_type, current_city, current_state, created_at, updated_at, last_seen_at";

type PeopleHit = {
  id: string;
  member_code?: string | null;
  subject_full_name?: string | null;
  status?: string | null;
  profile_type?: string | null;
  current_city?: string | null;
  current_state?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  last_seen_at?: string | null;
};

function statusLabel(status: string | null | undefined) {
  if (status === "on_hold") return "On hold";
  if (status === "hidden") return "Hidden";
  if (status === "active") return "Live";
  if (status === "pending_review") return "Review";
  if (status === "draft") return "Draft";
  if (status === "married") return "Marriage fixed";
  return status ? status.replace(/_/g, " ") : "—";
}

function kindLabel(type: string | null | undefined) {
  if (type === "vadhu") return "Bride";
  if (type === "vara") return "Groom";
  return "Profile";
}

function peopleHref(open: string, extra: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams();
  q.set("open", open);
  for (const [key, value] of Object.entries(extra)) {
    if (value) q.set(key, value);
  }
  return `/desk/people?${q.toString()}`;
}

export default async function DeskPeoplePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    status?: string;
    page?: string;
    open?: string;
    peek?: string;
    thread?: string;
    tab?: string;
    section?: string;
    view?: string;
    saved?: string;
    error?: string;
    cpage?: string;
    from?: string;
  }>;
}) {
  const desk = await requireDesk("/desk/people");
  if (!desk.allowed) return null;
  const { q: raw, sort: sortRaw, status: statusRaw, page: pageRaw, open, peek, thread, tab, section, view, saved, error, cpage, from: fromRaw } = await searchParams;
  const q = String(raw ?? "").trim().slice(0, 120);
  const status = ["active", "hidden", "on_hold", "draft", "pending_review", "married", "banned"].includes(String(statusRaw ?? ""))
    ? String(statusRaw)
    : "";
  const sort = parsePeopleSort(sortRaw);
  const spec = peopleSortSpec(sort);
  const page = deskPage(pageRaw);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;

  let hits: PeopleHit[] = [];
  let total = 0;
  let listError: { message?: string } | null = null;
  let photoRows: PrimaryPhotoRow[] = [];
  try {
    const adminIds = desk.admin ? new Set<string>() : await fetchAdminUserIds(db as never);
    if (staffAdminFilterFailed(adminIds, desk.admin)) {
      listError = { message: "role filter failed" };
    } else {
      const filterIds = adminIds instanceof Set ? adminIds : new Set<string>();
      let query = db
        .from("profiles")
        .select(HIT_COLS, { count: "exact" })
        .order(spec.column, { ascending: spec.ascending, nullsFirst: false }).order("id");
      if (!desk.admin && filterIds.size) {
        query = query.not("created_by", "in", `(${[...filterIds].join(",")})`);
      }
      if (status) query = query.eq("status", status);
      if (q && !UUID.test(q) && !isMemberCode(q)) {
        query = query.ilike("subject_full_name", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
      } else if (q && isMemberCode(q)) {
        query = query.eq("member_code", memberCodeLookup(q));
      } else if (q && UUID.test(q)) {
        query = query.eq("id", q);
      }
      const listed = await query.range(from, to);
      hits = (listed.data ?? []) as PeopleHit[];
      total = listed.count ?? hits.length;
      listError = listed.error;
      const hitIds = hits.map((row) => String(row.id));
      if (hitIds.length) {
        const photos = await db
          .from("media")
          .select("profile_id, storage_path, is_primary")
          .eq("kind", "photo")
          .eq("status", "approved")
          .in("profile_id", hitIds)
          .order("created_at");
        photoRows = ((photos.data ?? []) as PrimaryPhotoRow[]).filter(
          (row): row is PrimaryPhotoRow => Boolean(row.profile_id),
        );
      }
    }
  } catch (error) {
    console.error("Desk members directory failed", error);
    listError = { message: "directory failed" };
  }
  const photoMap = pickPrimaryPhotoMap(photoRows);
  const listQuery = (keepPage = false) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status) params.set("status", status);
    if (sort !== "newest") params.set("sort", sort);
    if (keepPage && page > 1) params.set("page", String(page));
    return params;
  };
  const listHref = (id: string) => {
    const params = listQuery(true);
    params.set("open", id);
    return `/desk/people?${params.toString()}`;
  };
  const listExtra = Object.fromEntries(listQuery());

  let ownerId = "";
  let openBlocked = false;
  let inspectBlocked = false;
  const inspectId = view && UUID.test(view) ? view : "";
  if (open) {
    const { data: ownerRow } = await db.from("profiles").select("created_by").eq("id", open).maybeSingle();
    ownerId = String(ownerRow?.created_by ?? "");
    const { data: owner } = ownerId
      ? await db.from("app_users").select("id, role").eq("id", ownerId).maybeSingle()
      : { data: null };
    openBlocked = !canReviewMemberProfile(desk.me, owner);
  }
  if (inspectId && inspectId !== open) {
    const { data: viewRow } = await db.from("profiles").select("created_by").eq("id", inspectId).maybeSingle();
    const viewOwnerId = String(viewRow?.created_by ?? "");
    const { data: viewOwner } = viewOwnerId
      ? await db.from("app_users").select("id, role").eq("id", viewOwnerId).maybeSingle()
      : { data: null };
    inspectBlocked = !canReviewMemberProfile(desk.me, viewOwner);
  }
  const fromLook = fromRaw === "look";
  const fileHref = open ? peopleHref(open, fromLook ? { from: "look" } : Object.fromEntries(listQuery(true))) : "/desk/people";
  const inboxHref = open
    ? peopleHref(open, { ...(fromLook ? { from: "look" } : Object.fromEntries(listQuery(true))), peek: "inbox", tab, thread, section })
    : fileHref;
  const profileCloseHref = inspectId ? inboxHref : fileHref;
  const closeQs = listQuery(true).toString();
  const closeList = fromLook ? "/desk/look" : closeQs ? `/desk/people?${closeQs}` : "/desk/people";
  const sealed = (
    <p className="desk-empty">Admin profile.</p>
  );

  return (
    <section className="desk-panel desk-file is-review">
      <header className="desk-panel-head desk-file-hero">
        <span className="desk-peek-seal" aria-hidden>
          ✦
        </span>
        <div>
          <p className="browse-kicker">Staff review · members</p>
          <h2>Directory</h2>
        </div>
        <em className="desk-peek-mark">Staff review</em>
        {listError ? null : <p>{total} {total === 1 ? "profile" : "profiles"}</p>}
      </header>
      <PeopleToolbar q={q} sort={sort} status={status} />
      {listError ? <p className="desk-empty" role="status">Could not load the directory. Refresh to try again.</p> : null}
      {!listError && (q || status) && !hits.length ? <p className="desk-empty">No profile matched this page.</p> : null}
      {hits.length ? (
        <ul className="desk-file-hits">
          {hits.map((row) => {
            const place = [row.current_city, row.current_state].filter(Boolean).join(", ");
            const thumb = publicMediaUrl(photoMap.get(row.id));
            return (
              <li key={row.id}>
                <Link href={listHref(row.id)} prefetch={false} className="desk-file-hit" scroll={false}>
                  <span className="desk-file-thumb">
                    {thumb ? (
                      <Image
                        src={thumb}
                        alt=""
                        fill
                        sizes="48px"
                        quality={40}
                        style={{ objectFit: "cover", objectPosition: "center 18%" }}
                      />
                    ) : (
                      <em>{(row.subject_full_name || "?").slice(0, 1)}</em>
                    )}
                  </span>
                  <span className="desk-file-hit-copy">
                    <strong>{row.subject_full_name || "Unnamed"}</strong>
                    <small>
                      {[row.member_code, kindLabel(row.profile_type), place || null].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                  <em className="desk-pill">{statusLabel(row.status)}</em>
                  <span className="desk-file-go" aria-hidden>
                    →
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : !q && !status && !listError ? (
        <p className="desk-empty">No profiles on file yet.</p>
      ) : null}
      <DeskPager path="/desk/people" page={page} count={total} extra={listExtra} always />

      {open && openBlocked ? (
        <DeskPeek title="Not available" kicker="Admin profile" closeHref={closeList} wide>
          {sealed}
        </DeskPeek>
      ) : null}
      {open && !openBlocked && !peek ? (
        <DeskPeek title="Member file" kicker="Staff" closeHref={closeList} wide>
          <MemberDossier db={db} id={open} fileHref={fileHref} />
        </DeskPeek>
      ) : null}
      {open && !openBlocked && peek === "profile" ? (
        <DeskPeek
          title={
            inspectBlocked
              ? "Not available"
              : inspectId && inspectId !== open
                ? "Other profile"
                : "This member's profile"
          }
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
      ) : null}
      {open && !openBlocked && peek === "changes" ? (
        <DeskPeek title="Change log" kicker="Before and after" closeHref={fileHref} wide>
          <ProfileChangeLog profileId={open} pageRaw={cpage} />
        </DeskPeek>
      ) : null}
      {open && !openBlocked && peek === "inbox" ? (
        <DeskPeek title="Inbox" kicker="Read only" closeHref={fileHref} wide>
          <StaffInboxPreview
            db={db}
            profileId={open}
            ownerId={ownerId}
            tab={tab}
            threadId={thread}
            section={section}
            baseHref={fileHref}
          />
        </DeskPeek>
      ) : null}
      {open && !openBlocked && peek === "edit" ? (
        <DeskPeek title="Edit biodata" kicker="Staff" closeHref={fileHref} wide>
          <StaffMemberEdit
            id={open}
            fileHref={fileHref}
            section={section}
            saved={saved === "1"}
            error={error}
          />
        </DeskPeek>
      ) : null}
    </section>
  );
}
