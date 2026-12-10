import { randomUUID } from "node:crypto";
import { CoversBoard, type CoverRow } from "@/app/desk/covers/covers-board";
import { DeskLane } from "@/app/desk/desk-lane";
import { DeskFilterForm } from "@/app/desk/desk-filter-form";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { formatInr, isAddonPlan, planByCode } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";

type Row = {
  id: string;
  user_id: string;
  profile_id: string | null;
  profile: { member_code: string } | null;
  person: { email: string; display_name: string | null } | null;
  plan_code: string;
  source: string;
  status: string;
  created_at: string;
  ends_at: string | null;
  note?: string | null;
};

function planState(row: { status: string; ends_at: string | null }) {
  if (row.status === "active" && row.ends_at && new Date(row.ends_at).getTime() < Date.now()) return "expired";
  return row.status;
}

const SHOW = ["waiting", "live", "expired", "all"] as const;
type Show = (typeof SHOW)[number];

function parseShow(raw: string | string[] | undefined): Show {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return SHOW.includes(value as Show) ? (value as Show) : "waiting";
}

export default async function DeskCoversPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; show?: string | string[]; open?: string }>;
}) {
  const desk = await requireDesk("/desk/covers");
  if (!desk.allowed) return null;
  const query = await searchParams;
  const show = parseShow(query.show);
  const page = deskPage(query.page);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;
  const now = new Date().toISOString();
  const liveFilter = `ends_at.is.null,ends_at.gt.${now}`;

  let catalog: Awaited<ReturnType<typeof fetchPlans>> = [];
  let list: Row[] = [];
  let total = 0;
  let pending = 0;
  let live = 0;
  let expired = 0;
  let listFailed = false;
  let liveOwners = new Set<string>();
  let liveProfiles = new Set<string | null>();

  try {
    let listedQuery = db
      .from("memberships")
      .select(
        "id, user_id, profile_id, plan_code, source, status, created_at, ends_at, note, profile:profiles!memberships_profile_id_fkey(member_code), person:app_users!memberships_user_id_fkey(email, display_name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to);

    if (show === "waiting") listedQuery = listedQuery.eq("status", "pending");
    else if (show === "live") listedQuery = listedQuery.eq("status", "active").or(liveFilter);
    else if (show === "expired") listedQuery = listedQuery.eq("status", "active").lt("ends_at", now);

    const [nextCatalog, listed, pendingCount, liveCount, expiredCount] = await Promise.all([
      fetchPlans(db),
      listedQuery.overrideTypes<Row[], { merge: false }>(),
      db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "pending"),
      db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").or(liveFilter),
      db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").lt("ends_at", now),
    ]);
    catalog = nextCatalog;
    list = listed.data ?? [];
    total = listed.count ?? list.length;
    listFailed = Boolean(listed.error);
    pending = pendingCount.count ?? 0;
    live = liveCount.count ?? 0;
    expired = expiredCount.count ?? 0;
    const userIds = [...new Set(list.filter((row) => row.status === "pending" && !isAddonPlan(row.plan_code))
      .map((row) => row.user_id))];
    const { data: liveRows } = userIds.length
      ? await db.from("memberships").select("user_id, profile_id").eq("status", "active").or(liveFilter).in("user_id", userIds)
      : { data: [] as { user_id: string; profile_id: string | null }[] };
    liveOwners = new Set((liveRows ?? []).map((row) => row.user_id));
    liveProfiles = new Set((liveRows ?? []).map((row) => row.profile_id));
  } catch (error) {
    console.error("Desk covers failed", error);
    return (
      <section className="desk-panel">
        <DeskLane kind="covers" />
        <header className="desk-panel-head">
          <div>
            <p className="browse-kicker">Covers</p>
            <h2>Paid</h2>
          </div>
        </header>
        <p className="desk-empty" role="status">Could not load memberships. Reload to try again.</p>
      </section>
    );
  }

  const rows: CoverRow[] = list.map((row) => {
    const plan = planByCode(row.plan_code, catalog);
    const state = planState(row);
    const replacesLive = row.status === "pending" && !isAddonPlan(row.plan_code)
      && (row.profile_id ? liveProfiles.has(row.profile_id) : liveOwners.has(row.user_id));
    return {
      id: row.id,
      user_id: row.user_id,
      profile_id: row.profile_id,
      member_code: row.profile?.member_code ?? null,
      email: row.person?.email || "",
      display_name: row.person?.display_name?.trim() || "Member",
      plan_code: row.plan_code,
      plan_name: plan?.name ?? row.plan_code,
      plan_price: plan ? `${plan.months} mo · ${formatInr(plan.priceInr)}` : "",
      source: row.source,
      status: row.status,
      cover_state: state,
      created_at: row.created_at,
      ends_at: row.ends_at,
      note: row.note ?? null,
      replaces_live: replacesLive,
    };
  });

  return (
    <section className="desk-panel">
      <DeskLane kind="covers" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Covers</p>
          <h2>Paid</h2>
        </div>
        <p>
          {pending} waiting · {live} live · {expired} expired
        </p>
      </header>
      <p className="browse-saved-note">
        Open a cover for Approve, Reject, Extend, Exchange, Refund, or Save note. Plan design stays under Analytics → Plans.
      </p>
      <DeskFilterForm className="desk-id-search" action="/desk/covers">
        <AutoSelect
          name="show"
          label="Show"
          value={show}
          options={[
            { id: "waiting", label: `Waiting (${pending})` },
            { id: "live", label: `Live (${live})` },
            { id: "expired", label: `Expired (${expired})` },
            { id: "all", label: "All covers" },
          ]}
        />
      </DeskFilterForm>
      <CoversBoard
        rows={rows}
        catalog={catalog.map(({ code, name, months, priceInr }) => ({ code, name, months, priceInr }))}
        admin={desk.admin}
        grantRequestId={randomUUID()}
        listFailed={listFailed}
      />
      <DeskPager path="/desk/covers" page={page} count={total} extra={{ show }} always />
    </section>
  );
}
