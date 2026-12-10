import { randomUUID } from "node:crypto";
import { addPlan, savePlan } from "@/app/desk/plans/actions";
import { GrantPlanForm, PlanRowActions } from "@/app/desk/plans/plan-action-forms";
import { PlanCatalogForm } from "@/app/desk/plans/plan-catalog-form";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { formatInr, isAddonPlan, perkText, planByCode, planThemeClass, WELCOME_PLAN_NAME, type PlanCard } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { cardClass, inputClass } from "@/lib/ui/classes";

function PlanFields({ plan, readOnly = false }: { plan?: PlanCard; readOnly?: boolean }) {
  return (
    <>
      <header className="plan-edit-hero">
        <i className="plan-edit-jewel" aria-hidden />
        <div>
          <p className="plan-edit-kicker">{plan ? plan.code : "new"}</p>
          <h3>{plan ? plan.name : "Compose a plan"}</h3>
          <p className="plan-edit-meta">
            {plan ? `${plan.months} months · ${formatInr(plan.priceInr)} · ${plan.interestLimit} profiles` : "Name it, price it, put it on sale"}
          </p>
        </div>
        {plan?.featured ? <span className="plan-edit-ribbon">Recommended</span> : null}
        {plan && !plan.forSale ? <span className="plan-edit-ribbon is-off">Off sale</span> : null}
      </header>
      {!plan ? (
        <label className="desk-ticket-note-label">
          Code
          <input name="code" required className={inputClass} placeholder="pearl" />
        </label>
      ) : (
        <input type="hidden" name="code" value={plan.code} />
      )}
      <label className="desk-ticket-note-label">
        Name
          <input name="name" required className={inputClass} defaultValue={plan?.name ?? ""} readOnly={readOnly} disabled={readOnly} />
      </label>
      <label className="desk-ticket-note-label">
        Months
        <input name="months" type="number" min={1} max={36} required className={inputClass} defaultValue={plan?.months ?? 6} readOnly={readOnly} disabled={readOnly} />
      </label>
      <label className="desk-ticket-note-label">
        Price (INR)
        <input name="price" type="number" min={0} max={999999} required className={inputClass} defaultValue={plan?.priceInr ?? 0} readOnly={readOnly} disabled={readOnly} />
      </label>
      <label className="desk-ticket-note-label">
        Sort
        <input name="sort_order" type="number" className={inputClass} defaultValue={plan?.sortOrder ?? 10} readOnly={readOnly} disabled={readOnly} />
      </label>
      <label className="desk-ticket-note-label">
        View cap
        <input
          name="interest_limit"
          type="number"
          min={1}
          max={9999}
          required
          className={inputClass}
          defaultValue={plan?.interestLimit ?? 80}
          readOnly={readOnly}
          disabled={readOnly}
        />
      </label>
      <label className="desk-ticket-note-label plan-edit-wide">
        Tagline
        <input name="tagline" className={inputClass} defaultValue={plan?.tagline ?? ""} readOnly={readOnly} disabled={readOnly} />
      </label>
      <label className="desk-ticket-note-label plan-edit-wide">
        Perks (one per line)
        <textarea name="perks" rows={4} className={inputClass} defaultValue={plan ? perkText(plan.perks) : ""} readOnly={readOnly} disabled={readOnly} />
      </label>
      <div className="plan-check-row">
        <label className="plan-check">
          <input type="checkbox" name="featured" defaultChecked={plan?.featured} disabled={readOnly} />
          <span>Recommended</span>
        </label>
        <label className="plan-check">
          <input type="checkbox" name="for_sale" defaultChecked={plan ? plan.forSale : true} disabled={readOnly} />
          <span>On sale</span>
        </label>
      </div>
    </>
  );
}

function sourceLabel(source: string) {
  if (source === "grant") return "Granted by staff";
  if (source === "request") return "Member request";
  if (source === "welcome") return WELCOME_PLAN_NAME;
  return source.replace(/_/g, " ");
}

function coverLabel(status: string) {
  if (status === "pending") return "Waiting";
  if (status === "active") return "Live";
  if (status === "expired") return "Expired";
  if (status === "declined") return "Rejected";
  return status.replace(/_/g, " ");
}

function planState(row: { status: string; ends_at: string | null }) {
  if (row.status === "active" && row.ends_at && new Date(row.ends_at).getTime() < Date.now()) return "expired";
  return row.status;
}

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

export default async function DeskPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const desk = await requireDesk("/desk/plans");
  if (!desk.allowed) return null;
  const { page: rawPage } = await searchParams;
  const page = deskPage(rawPage);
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
    const [nextCatalog, listed, pendingCount, liveCount, expiredCount] = await Promise.all([
      fetchPlans(db),
      db
        .from("memberships")
        .select(
          "id, user_id, profile_id, plan_code, source, status, created_at, ends_at, note, profile:profiles!memberships_profile_id_fkey(member_code), person:app_users!memberships_user_id_fkey(email, display_name)",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to)
        .overrideTypes<Row[], { merge: false }>(),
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
    console.error("Desk plans failed", error);
    return (
      <section className="desk-panel">
        <header className="desk-panel-head">
          <div>
            <p className="browse-kicker">Plans</p>
            <h2>Membership</h2>
          </div>
        </header>
        <p className="desk-empty" role="status">Could not load memberships. Reload to try again.</p>
      </section>
    );
  }
  const grants = list.filter((row) => row.source === "grant");

  return (
    <section className="desk-panel">
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Plans</p>
          <h2>Membership</h2>
        </div>
        <p>
          {pending} waiting · {live} live · {expired} expired
        </p>
      </header>
      <p className="browse-saved-note">
        Approve a paid request after UPI lands, Reject if it should not go live, Extend or Refund live covers, or grant a plan by profile ID. Do not grant to an admin account.
      </p>
      <div className="plan-edit-stack">
          <h3 className="plan-edit-title">Catalog</h3>
          <p className="plan-edit-lead">
            {desk.admin
              ? "Each cover has its own metal. Save a card and it stays in that world."
              : "Only an admin can edit plans. This login can read them."}
          </p>
          {catalog.map((plan) => (
            <PlanCatalogForm
              key={plan.code}
              action={savePlan}
              submitLabel={`Save ${plan.name}`}
              busyLabel="Saving…"
              savedLabel={`${plan.name} is saved`}
              theme={planThemeClass(plan.code)}
              readOnly={!desk.admin}
            >
              <PlanFields plan={plan} readOnly={!desk.admin} />
            </PlanCatalogForm>
          ))}
          {desk.admin ? (
          <PlanCatalogForm
            action={addPlan}
            submitLabel="Add plan"
            busyLabel="Adding…"
            savedLabel="Plan added to the catalog"
            ghost
            theme="is-custom"
          >
            <PlanFields />
          </PlanCatalogForm>
          ) : null}
      </div>
      {desk.admin ? (
        <GrantPlanForm catalog={catalog.map(({ code, name, months, priceInr }) => ({ code, name, months, priceInr }))}
          initialRequestId={randomUUID()} />
      ) : (
        <p className="browse-saved-note">Only an admin can grant a plan by profile ID. Staff can still approve or reject paid requests.</p>
      )}
      <ul className="desk-staff-list">
        {listFailed ? (
          <li className="desk-empty">Could not load memberships. Reload to try again.</li>
        ) : list.length ? (
          list.map((row) => {
            const plan = planByCode(row.plan_code, catalog);
            const who = row.person?.display_name?.trim() || "Member";
            const state = planState(row);
            const replacesLive = row.status === "pending" && !isAddonPlan(row.plan_code)
              && (row.profile_id ? liveProfiles.has(row.profile_id) : liveOwners.has(row.user_id));
            return (
              <li key={row.id} className={`${cardClass} desk-client-card`}>
                <header className="desk-client-head">
                  <div>
                    <p className="desk-client-kicker">{coverLabel(state)}</p>
                    <h3>{who}</h3>
                  </div>
                  <span className={`desk-pill ${state === "active" ? "is-done" : state === "expired" ? "is-hold" : state === "pending" ? "is-open" : ""}`}>
                    {coverLabel(state)}
                  </span>
                </header>
                <dl className="desk-client-facts">
                  <div>
                    <dt>Google account</dt>
                    <dd>{row.person?.email || "—"}</dd>
                  </div>
                  <div>
                    <dt>Profile ID</dt>
                    <dd>{row.profile?.member_code ?? (row.profile_id ? "—" : "Account-level (legacy)")}</dd>
                  </div>
                  <div>
                    <dt>Plan</dt>
                    <dd>
                      {plan?.name ?? row.plan_code}
                      {plan ? ` · ${plan.months} mo · ${formatInr(plan.priceInr)}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>How</dt>
                    <dd>{sourceLabel(row.source)}</dd>
                  </div>
                  <div>
                    <dt>Asked</dt>
                    <dd>{formatIstDateTime(row.created_at)}</dd>
                  </div>
                  {row.ends_at ? (
                    <div>
                      <dt>Until</dt>
                      <dd>{formatIstDateTime(row.ends_at)}</dd>
                    </div>
                  ) : null}
                  {row.note ? (
                    <div>
                      <dt>Invoice / note</dt>
                      <dd>{row.note}</dd>
                    </div>
                  ) : null}
                </dl>
                {replacesLive ? (
                  <p className="desk-profile-nudge">
                    Approve replaces the live cover {row.profile_id ? "for this profile" : "across this account"}.
                  </p>
                ) : null}
                <PlanRowActions
                  row={{ id: row.id, status: row.status, plan_code: row.plan_code, profile_id: row.profile_id, note: row.note }}
                  coverState={state}
                />
              </li>
            );
          })
        ) : (
          <li className="desk-empty">No plan requests yet. Welcome gifts do not appear here.</li>
        )}
      </ul>
      {grants.length ? (
        <>
          <h3 className="desk-section-title">Granted by staff (this page)</h3>
          <ul className="desk-staff-list">
            {grants.map((row) => (
              <li key={`g-${row.id}`} className="desk-ticket-meta">
                {row.person?.email || row.user_id} · {row.plan_code} · {coverLabel(planState(row))} · {formatIstDateTime(row.created_at)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <DeskPager path="/desk/plans" page={page} count={total} />
    </section>
  );
}
