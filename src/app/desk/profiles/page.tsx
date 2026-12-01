import { AutoSelect } from "@/app/desk/auto-select";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { setProfileStatus } from "@/app/desk/profiles/actions";
import { fetchAdminUserIds } from "@/lib/desk/admin-ids";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { activeContactFlags, contentFlagLabel } from "@/lib/moderation/content-flags";
import { formatIstDate } from "@/lib/time/ist";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";
import Link from "next/link";
import { profileOpenHref } from "@/lib/ui/dismiss";
const SELECT =
  "id, member_code, subject_full_name, status, is_complete, profile_type, created_by, created_at, about, trust_tier";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROFILE_STATUSES = [
  { id: "", label: "Ready for review" },
  { id: "pending_review", label: "In review" },
  { id: "draft", label: "Draft" },
  { id: "on_hold", label: "On hold" },
  { id: "active", label: "Live" },
  { id: "hidden", label: "Hidden" },
  { id: "married", label: "Married" },
  { id: "banned", label: "Closed" },
] as const;

type QueueView = "ready" | "incomplete";

function statusLabel(status: string) {
  if (status === "on_hold") return "On hold";
  if (status === "hidden") return "Hidden";
  if (status === "active") return "Live";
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
  about?: string | null;
  trust_tier?: string | null;
};

function needsReview(row: DeskProfile) {
  const status = String(row.status ?? "draft");
  return status === "pending_review" || (Boolean(row.is_complete) && status === "draft");
}

function ProfileDeskRow({ row }: { row: DeskProfile }) {
  const status = String(row.status ?? "draft");
  const review = needsReview(row);
  const flags = review ? activeContactFlags(typeof row.about === "string" ? row.about : "") : [];
  return (
    <li className={`${cardClass} card-3d desk-ticket-row desk-profile-row`}>
      <div className="desk-ticket-row-main desk-profile-summary">
        <div className="desk-ticket-row-head">
          <span className="desk-ticket-name">{row.subject_full_name || "Unnamed"}</span>
          <span className={`desk-pill ${status === "active" ? "is-done" : review ? "is-new" : status === "on_hold" ? "is-hold" : "is-new"}`}>
            {statusLabel(review ? "pending_review" : status)}
          </span>
        </div>
        <span className="desk-ticket-meta">
          {row.member_code || "No ID"} · {row.profile_type === "vadhu" ? "Bride" : row.profile_type === "vara" ? "Groom" : "Profile"}
          {row.created_at ? ` · ${formatIstDate(new Date(String(row.created_at)))}` : ""}
        </span>
        {flags.length ? (
          <span className="desk-ticket-flags">{flags.map((flag) => contentFlagLabel(flag)).join(" · ")}</span>
        ) : null}
      </div>
      <div className="desk-ticket-ops desk-profile-actions">
        {review && status !== "active" ? (
          <form action={setProfileStatus}>
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="status" value="active" />
            <button className={btnPrimary} type="submit">
              Approve
            </button>
          </form>
        ) : null}
        {status !== "on_hold" ? (
          <form action={setProfileStatus}>
            <input type="hidden" name="id" value={row.id} />
            <input type="hidden" name="status" value="on_hold" />
            <button className={btnGhost} type="submit">
              Hold
            </button>
          </form>
        ) : null}
        <Link href={profileOpenHref(row.id, "desk")} className={btnGhost}>
          Preview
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
  searchParams: Promise<{ q?: string; page?: string; view?: string; status?: string }>;
}) {
  const desk = await requireDesk("/desk/profiles");
  if (!desk.allowed) return null;
  const { q: rawQ, page: rawPage, view: rawView, status: statusRaw } = await searchParams;
  const status = PROFILE_STATUSES.some((item) => item.id === statusRaw && item.id) ? String(statusRaw) : "";
  const q = (rawQ ?? "").trim();
  const view: QueueView = rawView === "incomplete" ? "incomplete" : "ready";
  const page = deskPage(rawPage);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;
  const adminIds = desk.admin ? new Set<string>() : await fetchAdminUserIds(db as never);

  let found: DeskProfile[] = [];
  let listed: DeskProfile[] = [];
  let readyCount = 0;
  let incompleteCount = 0;
  let missing = false;

  if (q || status) {
    if (!q) {
      const listedStatus = await excludeAdmins(
        db.from("profiles").select(SELECT).eq("status", status).order("created_at", { ascending: false }).limit(50),
        adminIds,
      );
      found = ((await listedStatus).data ?? []).filter((row) => desk.admin || !adminIds.has(String((row as DeskProfile).created_by))) as DeskProfile[];
      missing = found.length === 0;
    } else {
    const code = q.trim().toUpperCase();
    const compact = code.replace(/[^A-Z0-9]/g, "");
    const digits = compact.replace(/\D/g, "");
    const shaped = compact.match(/^MC([A-Z]{2})([FMX])(\d+)$/);
    const byId = UUID.test(q.trim());
    const { data } = byId
      ? await db.from("profiles").select(SELECT).eq("id", q.trim())
      : await db
          .from("profiles")
          .select(SELECT)
          .or(
            [
              `member_code.ilike.%${code.replace(/[%_,]/g, "")}%`,
              shaped ? `member_code.ilike.%MC-${shaped[1]}-${shaped[2]}-${shaped[3]}%` : "",
              digits.length >= 4 ? `member_code.ilike.%${digits}%` : "",
            ]
              .filter(Boolean)
              .join(","),
          )
          .order("member_code")
          .limit(50);
    let rows = (data ?? []) as DeskProfile[];
    if (status) rows = rows.filter((row) => row.status === status);
    found = rows.filter((row) => desk.admin || !adminIds.has(String(row.created_by)));
    missing = found.length === 0;
    }
  } else {
    const readyQuery = () =>
      excludeAdmins(
        db
        .from("profiles")
        .select(SELECT, { count: "exact" })
        .or("status.eq.pending_review,and(status.eq.draft,is_complete.eq.true)")
        .order("created_at", { ascending: false }),
        adminIds,
      );
    const incompleteQuery = () =>
      excludeAdmins(
        db
          .from("profiles")
          .select(SELECT, { count: "exact" })
          .eq("status", "draft")
          .eq("is_complete", false)
          .order("created_at", { ascending: false }),
        adminIds,
      );
    const readyListed = view === "ready";
    const [readyResult, incompleteResult] = await Promise.all([
      readyListed
        ? readyQuery().range(from, to)
        : excludeAdmins(
            db
              .from("profiles")
              .select("id", { count: "exact", head: true })
              .or("status.eq.pending_review,and(status.eq.draft,is_complete.eq.true)"),
            adminIds,
          ),
      readyListed
        ? excludeAdmins(
            db.from("profiles").select("id", { count: "exact", head: true }).eq("status", "draft").eq("is_complete", false),
            adminIds,
          )
        : incompleteQuery().range(from, to),
    ]);
    readyCount = readyResult.count ?? 0;
    incompleteCount = incompleteResult.count ?? 0;
    listed = (view === "ready" ? readyResult.data : incompleteResult.data) ?? [];
  }

  return (
    <section className="desk-panel">
      <DeskLane kind="queue" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Review</p>
          <h2>Queue</h2>
        </div>
        <p>{q || status ? (found.length ? `${found.length} found` : "No match") : `${view === "ready" ? readyCount : incompleteCount} shown`}</p>
      </header>
      <form className="desk-id-search" action="/desk/profiles" method="get">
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
        <button className={btnPrimary} type="submit">
          Find
        </button>
        {q || status ? (
          <Link href="/desk/profiles" className={btnGhost}>
            Queue
          </Link>
        ) : null}
      </form>
      {q || status ? (
        found.length ? (
          <ul className="desk-ticket-list">
            {found.map((row) => (
              <ProfileDeskRow key={row.id} row={row} />
            ))}
          </ul>
        ) : missing ? (
          <p className="desk-empty">No profile for that ID.</p>
        ) : null
      ) : (
        <>
          <nav className="desk-profile-queues" aria-label="Profile queues">
            <Link className={view === "ready" ? "is-active" : ""} href="/desk/profiles">
              Ready <span>{readyCount}</span>
            </Link>
            <Link className={view === "incomplete" ? "is-active" : ""} href="/desk/profiles?view=incomplete">
              Incomplete <span>{incompleteCount}</span>
            </Link>
          </nav>
          {listed.length ? (
            <>
          <ul className="desk-ticket-list">
            {listed.map((row) => (
              <ProfileDeskRow key={row.id} row={row} />
            ))}
          </ul>
              <DeskPager path="/desk/profiles" page={page} count={view === "ready" ? readyCount : incompleteCount} extra={view === "incomplete" ? { view } : {}} />
            </>
          ) : (
            <p className="desk-empty">
              {view === "ready" ? "None waiting." : "None incomplete."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
