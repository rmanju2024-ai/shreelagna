import { addPlan, confirmPlan, declinePlan, extendPlan, grantPlan, notePlanInvoice, refundPlan, savePlan } from "@/app/desk/plans/actions";
import { PlanCatalogForm } from "@/app/desk/plans/plan-catalog-form";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { formatInr, perkText, planByCode, planThemeClass, WELCOME_PLAN_NAME, type PlanCard } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost, btnPrimary, cardClass, inputClass } from "@/lib/ui/classes";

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
  if (status === "declined") return "Declined";
  return status.replace(/_/g, " ");
}

function planState(row: { status: string; ends_at: string | null }) {
  if (row.status === "active" && row.ends_at && new Date(row.ends_at).getTime() < Date.now()) return "expired";
  return row.status;
}

type Row = {
  id: string;
  user_id: string;
  plan_code: string;
  source: string;
  status: string;
  created_at: string;
  ends_at: string | null;
  note?: string | null;
  activated_by?: string | null;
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
  const [catalog, listed, pendingCount, liveCount, expiredCount] = await Promise.all([
    fetchPlans(db),
    db
      .from("memberships")
      .select("id, user_id, plan_code, source, status, created_at, ends_at, note, activated_by", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to),
    db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`),
    db.from("memberships").select("id", { count: "exact", head: true }).eq("status", "active").lt("ends_at", new Date().toISOString()),
  ]);
  const list = (listed.data ?? []) as Row[];
  const total = listed.count ?? list.length;
  const userIds = [...new Set(list.map((row) => row.user_id))];
  const { data: people } = userIds.length
    ? await db.from("app_users").select("id, email, display_name").in("id", userIds)
    : { data: [] as { id: string; email: string; display_name: string | null }[] };
  const names = new Map((people ?? []).map((row) => [row.id, row]));
  const { data: liveRows } = userIds.length
    ? await db.from("memberships").select("user_id").eq("status", "active").in("user_id", userIds)
    : { data: [] as { user_id: string }[] };
  const liveOwners = new Set((liveRows ?? []).map((row) => row.user_id));
  const grants = list.filter((row) => row.source === "grant");
  const pending = pendingCount.count ?? 0;
  const live = liveCount.count ?? 0;
  const expired = expiredCount.count ?? 0;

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
        Confirm a paid request after UPI, or grant a plan by Gmail. Do not grant to an admin account.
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
      <form action={grantPlan} className="desk-ticket-note-form plans-grant">
        <label className="desk-ticket-note-label">
          Profile ID
          <input name="member" required className={inputClass} placeholder="MC-IN-F-44093842" autoComplete="off" />
        </label>
        <label className="desk-ticket-note-label">
          Plan
          <select name="plan" className={inputClass} defaultValue="gold">
            {catalog.map((plan) => (
              <option key={plan.code} value={plan.code}>
                {plan.name} · {plan.months} mo · {formatInr(plan.priceInr)}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={btnPrimary}>
          Grant plan
        </button>
      </form>
      <ul className="desk-staff-list">
        {list.length ? (
          list.map((row) => {
            const person = names.get(row.user_id);
            const plan = planByCode(row.plan_code, catalog);
            const who = person?.display_name?.trim() || "Member";
            const state = planState(row);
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
                    <dt>Gmail</dt>
                    <dd>{person?.email || "—"}</dd>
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
                {row.status === "pending" && liveOwners.has(row.user_id) ? (
                  <p className="desk-profile-nudge">Already has live cover — Confirm replaces it.</p>
                ) : null}
                {row.status === "pending" ? (
                  <span className="plans-desk-actions">
                    <form action={confirmPlan}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className={btnPrimary}>
                        Confirm
                      </button>
                    </form>
                    <form action={declinePlan}>
                      <input type="hidden" name="id" value={row.id} />
                      <button type="submit" className={btnGhost}>
                        Decline
                      </button>
                    </form>
                  </span>
                ) : null}
                {row.status === "active" ? (
                  <div className="plans-desk-money">
                    <form action={extendPlan} className="desk-assign-bar">
                      <input type="hidden" name="id" value={row.id} />
                      <label className="desk-ticket-note-label">
                        Extra months
                        <input name="months" type="number" min={1} max={24} defaultValue={1} className={inputClass} />
                      </label>
                      <button type="submit" className={btnGhost}>
                        Extend
                      </button>
                    </form>
                    <form action={notePlanInvoice} className="desk-assign-bar">
                      <input type="hidden" name="id" value={row.id} />
                      <input name="note" className={inputClass} placeholder="UPI ref / invoice note" defaultValue={row.note ?? ""} />
                      <button type="submit" className={btnGhost}>
                        Save note
                      </button>
                    </form>
                    <form action={refundPlan} className="desk-assign-bar">
                      <input type="hidden" name="id" value={row.id} />
                      <input name="note" className={inputClass} placeholder="Refund reason" />
                      <button type="submit" className={btnGhost}>
                        Refund / cancel
                      </button>
                    </form>
                  </div>
                ) : null}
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
                {names.get(row.user_id)?.email || row.user_id} · {row.plan_code} · {coverLabel(planState(row))} · {formatIstDateTime(row.created_at)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <DeskPager path="/desk/plans" page={page} count={total} />
    </section>
  );
}
