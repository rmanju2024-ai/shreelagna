import { DeskLookBoard } from "@/app/desk/look/desk-look-board";
import { fetchAdminUserIds, ownerIsAdmin, staffAdminFilterFailed } from "@/lib/desk/admin-ids";
import { requireDesk } from "@/lib/desk/access";
import { lookCardFromRow, LOOK_LIST_LIMIT, LOOK_STATUSES } from "@/lib/desk/look-cards";
import { planByCode } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { LOOK_PROFILE_SELECT, BROWSE_PROFILE_SELECT_STAR, loadBrowsePhotoMap } from "@/lib/match/browse-query";
import { loadFaithCatalog } from "@/lib/profile/load-form-lists";
import { createServiceClient } from "@/lib/supabase/server";

type AllowedDesk = Extract<Awaited<ReturnType<typeof requireDesk>>, { allowed: true }>;

export default async function DeskLookPage() {
  const desk = await requireDesk("/desk/look");
  if (!desk.allowed) return null;
  const view = await loadLook(desk).catch((error) => {
    console.error("Desk filters failed", error);
    return null;
  });
  return view ?? <p className="desk-empty" role="status">Could not load Filters. Refresh to try again.</p>;
}

async function loadLook(desk: AllowedDesk) {
  const db = createServiceClient() ?? desk.supabase;
  const [adminIds, faith, catalog] = await Promise.all([
    desk.admin ? Promise.resolve(new Set<string>()) : fetchAdminUserIds(db as never),
    loadFaithCatalog(),
    fetchPlans(db),
  ]);
  if (staffAdminFilterFailed(adminIds, desk.admin)) {
    return <p className="desk-empty" role="status">Could not load Filters. Refresh to try again.</p>;
  }
  const filterIds = adminIds instanceof Set ? adminIds : new Set<string>();
  const listQuery = async (cols: string) => {
    let query = db
      .from("profiles")
      .select(cols)
      .in("status", LOOK_STATUSES)
      .order("updated_at", { ascending: false })
      .order("id").limit(LOOK_LIST_LIMIT + 1);
    if (filterIds.size) query = query.not("created_by", "in", `(${[...filterIds].join(",")})`);
    return await query as unknown as { data: Record<string, unknown>[] | null; error: { code?: string } | null };
  };

  let listData = await listQuery(LOOK_PROFILE_SELECT);
  if (listData.error?.code === "42703") listData = await listQuery(BROWSE_PROFILE_SELECT_STAR);
  if (listData.error) return <p className="desk-empty" role="status">Could not load Filters. Refresh to try again.</p>;

  const resultRows = (listData.data ?? []).filter((row) => desk.admin || !ownerIsAdmin(row.created_by, filterIds));
  const rows = resultRows.slice(0, LOOK_LIST_LIMIT);
  const ownerIds = [...new Set(rows.map((row) => String(row.created_by ?? "")).filter(Boolean))];
  const ids = rows.map((row) => String(row.id));
  const now = new Date();
  const paidQueries = Array.from({ length: Math.ceil(ownerIds.length / 50) }, (_, index) =>
    db.from("memberships").select("user_id, profile_id, ends_at, plan_code")
      .eq("status", "active").or(`ends_at.is.null,ends_at.gt.${now.toISOString()}`)
      .in("user_id", ownerIds.slice(index * 50, (index + 1) * 50)),
  );
  const [paidResults, photoMap] = await Promise.all([
    Promise.all(paidQueries),
    loadBrowsePhotoMap(db, ids),
  ]);
  if (paidResults.some((result) => result.error)) {
    return <p className="desk-empty" role="status">Could not load plan filters. Refresh to try again.</p>;
  }
  const planByProfile = new Map<string, string>();
  const planByOwner = new Map<string, string>();
  for (const row of paidResults.flatMap((result) => result.data ?? [])) {
    const name = planByCode(row.plan_code, catalog)?.name ?? "Paid plan";
    if (row.profile_id) planByProfile.set(row.profile_id, name);
    else planByOwner.set(row.user_id, name);
  }
  const notes = rows.map((row) => {
    const plan = planByProfile.get(String(row.id)) ?? planByOwner.get(String(row.created_by ?? ""));
    return lookCardFromRow(
      {
        ...row,
        subscribed: Boolean(plan),
        plan_name: plan ?? null,
      },
      photoMap,
      now.getTime(),
    );
  });

  return (
    <DeskLookBoard
      notes={notes}
      limited={resultRows.length > LOOK_LIST_LIMIT}
      religions={[...new Set(faith.religions.map((row) => row.name).filter(Boolean))]}
      communities={[...new Set(faith.communities.map((row) => row.name).filter(Boolean))]}
    />
  );
}
