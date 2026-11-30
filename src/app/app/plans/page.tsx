import { BackToAccount } from "@/components/back-to-account";
import { requestPlan } from "@/app/app/plans/actions";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import {
  WELCOME_INTEREST_LIMIT,
  WELCOME_PLAN_NAME,
  formatInr,
  planBenefitLines,
  planByCode,
  planThemeClass,
} from "@/lib/membership/catalog";
import { fetchPendingPlanCode, fetchPlans, loadInterestQuota, loadMembership } from "@/lib/membership/load";
import { formatIstDate } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { redirect } from "next/navigation";
import { profileOpenHref } from "@/lib/ui/dismiss";

export const dynamic = "force-dynamic";

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ requested?: string; error?: string }>;
}) {
  const { requested, error } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/plans");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const db = createServiceClient() ?? supabase;
  const working = await requireWorkingProfile(supabase, me);
  const [access, plans, pendingCode] = await Promise.all([
    loadMembership(db, me, { id: working.id, created_at: working.listed.find((row) => row.id === working.id)?.created_at }),
    fetchPlans(db),
    fetchPendingPlanCode(db, me.id, working.id),
  ]);
  const quota = await loadInterestQuota(db, me, access, [working.id], plans);
  const { data: touchRows } = quota.touchedIds.length
    ? await db.from("profiles").select("id, subject_full_name, member_code").in("id", quota.touchedIds)
    : { data: [] as { id: string; subject_full_name?: string | null; member_code?: string | null }[] };
  const catalog = plans.filter((plan) => plan.forSale && !plan.addon);
  const addons = plans.filter((plan) => plan.forSale && plan.addon);
  const pending = planByCode(pendingCode, plans);
  const house = access.kind === "house";

  return (
    <PageShell><BackToAccount />
      <section className="plans-stage">
        <div className="plans-header">
          <p className="browse-kicker">Membership</p>
          <h1>Plans</h1>
          <p className="plans-intro">Each bride or groom has their own plan. One unique family is one count on this profile. Five new families a day. Chat stays open on families already introduced.</p>
        </div>

        <div className={`plans-status is-${access.kind}`}>
          <div>
            <span className="plans-label">{access.live ? "Current plan" : access.lapsed ? "Licence ended" : "No plan"}</span>
            <h2>{access.label}</h2>
            {access.until ? (
              <p>
                Until {formatIstDate(access.until)}
                {access.daysLeft ? ` · ${access.daysLeft}d left` : ""}
              </p>
            ) : null}
            {access.live && quota.limit !== null ? (
              <p>
                Used {quota.used} of {quota.limit} · {quota.left ?? 0} left
              </p>
            ) : access.live ? (
              <p>This profile used: {quota.used} (unique families viewed or sent interest)</p>
            ) : (
              <p>
                {access.lapsed
                  ? "You can open a short profile only, and you cannot send a new interest. You can still reply to an interest you received, and after you accept, that one profile and chat stay open."
                  : "Search remains open. A send request or contact view needs a plan."}
              </p>
            )}
          </div>
          {access.live && quota.limit !== null ? (
            <div className="plans-meter">
              <b>{quota.left ?? 0}</b>
              <small>left</small>
            </div>
          ) : null}
        </div>

        {access.live && quota.limit !== null ? (
          <details className="plans-usage">
            <summary>How this count works · click for more details</summary>
            <p>
              Interest sent or contact viewed on the same family is one count. A later action on that family is not counted again.
            </p>
            <p>
              This period: {quota.used} used · {quota.left ?? 0} left of {quota.limit}.
            </p>
            {quota.touchedIds.length ? (
              <ul className="plans-usage-list">
                {(touchRows ?? []).map((row) => (
                  <li key={row.id}>
                    <a href={profileOpenHref(row.id, "plans")}>
                      {row.subject_full_name?.trim() || row.member_code || "Profile"}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No profiles counted yet this period.</p>
            )}
          </details>
        ) : null}

        {pending || requested || error ? (
          <p className={`plans-msg${error ? " is-error" : ""}`}>
            {error
              ? "Could not save your request. Please try again."
              : pending
                ? `${pending.name} requested. Our team will contact you.`
                : "Request received. Our team will contact you."}
          </p>
        ) : null}

        <div className="plans-welcome-banner">
          <div>
            <h3>🎁 {WELCOME_PLAN_NAME}</h3>
            <p>
              {WELCOME_INTEREST_LIMIT} families in the first 2 months. Interest sent or contact viewed on the same family is one count.
            </p>
          </div>
        </div>

        <ul className="plans-grid">
          <li className="plans-card is-welcome">
            <div className="plans-card-head">
              <p className="plans-months">2 months</p>
              <span className="plans-mark is-live">{access.kind === "welcome" ? "Active" : "Automatic"}</span>
            </div>
            <h2>{WELCOME_PLAN_NAME}</h2>
            <p className="plans-price">Free <small>from joining</small></p>
            <p className="plans-desc">Applied automatically.</p>
            <ul className="plans-benefits">
              {planBenefitLines(WELCOME_INTEREST_LIMIT).map((line) => (
                <li key={line}>✔ {line}</li>
              ))}
            </ul>
            <p className="plans-status-badge">{access.kind === "welcome" ? "Live now" : "Completed"}</p>
          </li>

          {catalog.map((plan) => {
            const on = access.planCode === plan.code;
            const asked = pending?.code === plan.code;
            return (
              <li key={plan.code} className={`plans-card ${planThemeClass(plan.code)}${plan.featured ? " is-featured" : ""}${on ? " is-active" : ""}`}>
                <div className="plans-card-head">
                  <p className="plans-months">{plan.months} months</p>
                  <span className="plans-marks">
                    {on ? <span className="plans-mark is-live">Active</span> : null}
                    {plan.featured ? <span className="plans-mark">Recommended</span> : null}
                  </span>
                </div>
                <h2>{plan.name}</h2>
                <p className="plans-price">{formatInr(plan.priceInr)} <small>indicative</small></p>
                <p className="plans-desc">{plan.tagline}</p>
                <ul className="plans-benefits">
                  {planBenefitLines(plan.interestLimit).map((line) => (
                    <li key={line}>✔ {line}</li>
                  ))}
                </ul>
                {house ? (
                  <p className="plans-note">Staff and admin already have access.</p>
                ) : on ? (
                  <p className="plans-status-badge">This plan is live</p>
                ) : (
                  <form action={requestPlan}>
                    <input type="hidden" name="plan" value={plan.code} />
                    <button type="submit" className={`plans-btn${plan.featured ? " is-primary" : ""}`}>
                      {asked ? "Requested ✓" : access.kind === "paid" ? `Upgrade to ${plan.name}` : `Choose ${plan.name}`}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>

        {addons.length ? (
          <ul className="plans-grid">
            {addons.map((plan) => {
              const asked = pending?.code === plan.code;
              return (
                <li key={plan.code} className={`plans-card is-addon ${planThemeClass(plan.code)}`}>
                  <p className="plans-months">Add-on</p>
                  <h2>{plan.name}</h2>
                  <p className="plans-price">{formatInr(plan.priceInr)} <small>indicative</small></p>
                  <p className="plans-desc">{plan.tagline}</p>
                  <ul className="plans-benefits">
                    {plan.perks.map((line) => (
                      <li key={line}>✔ {line}</li>
                    ))}
                  </ul>
                  {house ? (
                    <p className="plans-note">Staff and admin already have access.</p>
                  ) : (
                    <form action={requestPlan}>
                      <input type="hidden" name="plan" value={plan.code} />
                      <button type="submit" className="plans-btn is-primary">
                        {asked ? "Requested ✓" : `Request ${plan.name}`}
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    </PageShell>
  );
}
