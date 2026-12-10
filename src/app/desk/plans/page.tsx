import { addPlan, savePlan } from "@/app/desk/plans/actions";
import { PlanCatalogForm } from "@/app/desk/plans/plan-catalog-form";
import { requireDesk } from "@/lib/desk/access";
import { formatInr, perkText, planThemeClass, type PlanCard } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { inputClass } from "@/lib/ui/classes";
import Link from "next/link";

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

export default async function DeskPlansPage() {
  const desk = await requireDesk("/desk/plans");
  if (!desk.allowed) return null;
  const db = createServiceClient() ?? desk.supabase;
  let catalog: Awaited<ReturnType<typeof fetchPlans>> = [];
  try {
    catalog = await fetchPlans(db);
  } catch (error) {
    console.error("Desk plans catalog failed", error);
    return (
      <section className="desk-panel">
        <header className="desk-panel-head">
          <div>
            <p className="browse-kicker">Plans</p>
            <h2>Design</h2>
          </div>
        </header>
        <p className="desk-empty" role="status">Could not load the catalog. Reload to try again.</p>
      </section>
    );
  }

  return (
    <section className="desk-panel">
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Plans</p>
          <h2>Design</h2>
        </div>
      </header>
      <p className="browse-saved-note">
        Design and price membership covers here. Approve requests, extend, exchange, or refund under{" "}
        <Link className="underline" href="/desk/covers">Review → Covers → Paid</Link>.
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
    </section>
  );
}
