import Link from "next/link";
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
import { fetchMembershipHistory } from "@/lib/membership/history";
import { fetchPendingPlanCode, fetchPlans, loadInterestQuota, loadMembership } from "@/lib/membership/load";
import { formatIstDate, formatIstDateTime } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";
import { isStaffRole } from "@/lib/desk/access";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { workingProfileId } from "@/lib/profile/working-profile";
import { redirect } from "next/navigation";
import { profileOpenHref } from "@/lib/ui/dismiss";

export const dynamic = "force-dynamic";

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/plans");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const db = createServiceClient() ?? supabase;
  const house = isStaffRole(me.role);
  const listed = house ? [] : await listOwnProfiles(supabase, me.id, { throwOnError: true }).catch(() => null);
  const profileId = workingProfileId(me.active_profile_id, (listed ?? []).map((row) => row.id));
  const profile = listed?.find((row) => row.id === profileId);
  const [access, plans, pendingCode] = await Promise.all([
    loadMembership(db, me, profile),
    fetchPlans(db),
    fetchPendingPlanCode(db, me.id, profileId, { throwOnError: true }).catch(() => undefined),
  ]);
  const history = profile && !house
    ? await fetchMembershipHistory(db, me.id, profile.id, plans)
    : [];
  const quota = access.live && profileId ? await loadInterestQuota(db, me, access, [profileId], plans) : null;
  const { data: touchRows } = quota?.touchedIds.length
    ? await db.from("profiles").select("id, subject_full_name, member_code").in("id", quota.touchedIds)
    : { data: [] as { id: string; subject_full_name?: string | null; member_code?: string | null }[] };
  const catalog = plans.filter((plan) => plan.forSale && !plan.addon);
  const addons = plans.filter((plan) => plan.forSale && plan.addon);
  const pending = planByCode(pendingCode, plans);
  const renewPlan = profile && !house && access.lapsed
    ? (access.planCode ? planByCode(access.planCode, catalog) : null)
    : null;
  const showRenew = Boolean(profile && !house && access.lapsed);
  const renewPending = Boolean(renewPlan && pendingCode === renewPlan.code);
  const requestError = error === "profile"
    ? "Your working profile changed. Review the profile shown here before you request a plan."
    : error === "unavailable"
      ? "This plan isn’t available to request for this profile right now."
      : error === "request"
        ? "Could not save your request. Please try again."
        : null;

  return (
    <PageShell><BackToAccount />
      <section className="plans-stage">
        <div className="plans-header">
          <p className="browse-kicker">Membership</p>
          <h1>Plans</h1>
          {profile ? (
            <p className="plans-intro wrap-anywhere">
              Plans and usage for <strong>{profile.subject_full_name?.trim() || profile.member_code || "your working profile"}</strong>.
              {listed && listed.length > 1 ? <> <Link className="underline" href="/?pick=1">Switch profile</Link></> : null}
              {" "}There’s no payment when you request a plan.
            </p>
          ) : !house ? (
            <p className="plans-intro">
              {listed === null ? <>Could not load your profiles. <Link className="underline" href="/app/plans">Try again</Link>.</>
                : listed.length ? <>Plans are per profile. <Link className="underline" href="/?pick=1">Choose a profile</Link> to request a plan.</>
                  : <>Plans are per profile. <Link className="underline" href="/app/profiles/new">Create a profile</Link> to get started.</>}
            </p>
          ) : null}
        </div>

        <div className={`plans-status is-${access.kind}`}>
          <div>
            <span className="plans-label">{access.live ? "Current access" : "Access status"}</span>
            <h2>{access.label}</h2>
            {access.until ? (
              <p>
                {access.live ? "Until" : "Ended on"} {formatIstDate(access.until)}
                {access.daysLeft ? ` · ${access.daysLeft}d left` : ""}
              </p>
            ) : null}
            {quota && quota.limit !== null ? (
              <p>
                Used {quota.used} of {quota.limit} · {quota.left ?? 0} left. Sending an interest or opening contact details counts once per match.
              </p>
            ) : profile && !access.live ? (
              <p>
                {access.lapsed
                  ? "You can still browse short profiles and respond to interests you received. New interests need a live plan. Accepted chats can stay open."
                  : "You can browse without a plan. Sending a new interest or opening new contact details needs a live plan."}
              </p>
            ) : null}
          </div>
          {quota && quota.limit !== null ? (
            <div className="plans-meter">
              <b>{quota.left ?? 0}</b>
              <small>left</small>
            </div>
          ) : null}
        </div>

        {touchRows?.length ? (
          <details className="plans-usage">
            <summary>Profiles counted this period</summary>
            <ul className="plans-usage-list wrap-anywhere">
              {touchRows.map((row) => (
                <li key={row.id}>
                  <a href={profileOpenHref(row.id, "plans")}>
                    {row.subject_full_name?.trim() || row.member_code || "Profile"}
                  </a>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {requestError ? <p className="plans-msg is-error" role="alert">{requestError}</p> : null}
        {pendingCode === undefined ? (
          <p className="plans-msg is-error" role="status">Could not check your pending request. Refresh to try again.</p>
        ) : null}
        {pendingCode && !renewPending ? (
          <p className="plans-msg wrap-anywhere" role="status">
            {pending ? `${pending.name} requested.` : "Plan requested."} Our team will contact you.
            {" "}Requesting another plan or add-on replaces this pending request.
          </p>
        ) : null}

        {history.length ? (
          <details className="plans-history" open={history.some((row) => row.outcome === "Waiting" || row.outcome === "Not approved" || row.outcome === "Cancelled")}>
            <summary>Membership history</summary>
            <p className="plans-history-lead">
              Approvals, closed requests, extensions, and cancellations for this profile stay here.
            </p>
            <ol className="plans-history-list">
              {history.map((row) => (
                <li key={row.id}>
                  <div>
                    <b>{row.planName}</b>
                    <span className={`plans-history-mark is-${row.outcome === "Live" ? "live" : row.outcome === "Waiting" ? "wait" : "done"}`}>
                      {row.outcome}
                    </span>
                  </div>
                  <p>{row.detail}</p>
                  <time dateTime={row.when}>{formatIstDateTime(row.when)}</time>
                </li>
              ))}
            </ol>
          </details>
        ) : null}

        {showRenew && profile ? (
          <section className="plans-renew" aria-labelledby="plans-renew-title">
            <header className="plans-renew-head">
              <p className="browse-kicker">Continue membership</p>
              <h2 id="plans-renew-title">Renew</h2>
              <p>
                {renewPlan
                  ? `Your ${renewPlan.name} cover ended. Renew it to restore interests and new contact details.`
                  : "Your previous cover ended. Choose a plan below to continue, or renew once your last plan is back on sale."}
              </p>
            </header>
            {renewPlan ? (
              <article className={`plans-renew-hero ${planThemeClass(renewPlan.code)}`}>
                <div className="plans-renew-copy">
                  <span className="plans-renew-badge">{renewPending ? "Renew pending" : "Previous plan"}</span>
                  <h3>{renewPlan.name}</h3>
                  <p className="plans-price">{formatInr(renewPlan.priceInr)} <small>indicative · {renewPlan.months} months</small></p>
                  <p className="plans-desc">{renewPlan.tagline}</p>
                  <ul className="plans-benefits">
                    {planBenefitLines(renewPlan.interestLimit).map((line) => (
                      <li key={line}>✔ {line}</li>
                    ))}
                  </ul>
                </div>
                <div className="plans-renew-cta">
                  {renewPending ? (
                    <p className="plans-renew-pending" role="status">
                      Renew requested. Our team will contact you. Choosing another plan replaces this request.
                    </p>
                  ) : (
                    <form action={requestPlan}>
                      <input type="hidden" name="plan" value={renewPlan.code} />
                      <input type="hidden" name="profile" value={profile.id} />
                      <button type="submit" className="plans-btn is-primary plans-renew-btn">
                        Renew {renewPlan.name}
                      </button>
                    </form>
                  )}
                </div>
              </article>
            ) : null}
            {catalog.some((plan) => plan.code !== renewPlan?.code) ? (
              <p className="plans-renew-switch">Prefer a different cover? Request another plan in the catalog below.</p>
            ) : null}
          </section>
        ) : null}

        <ul className="plans-grid">
          <li className="plans-card is-welcome">
            <div className="plans-card-head">
              <p className="plans-months">2 months</p>
              <span className="plans-mark is-live">{access.kind === "welcome" ? "Active" : "Automatic"}</span>
            </div>
            <h2>{WELCOME_PLAN_NAME}</h2>
            <p className="plans-price">Free <small>from profile creation</small></p>
            <p className="plans-desc">Applied automatically.</p>
            <ul className="plans-benefits">
              {planBenefitLines(WELCOME_INTEREST_LIMIT).map((line) => (
                <li key={line}>✔ {line}</li>
              ))}
            </ul>
            <p className={access.kind === "welcome" ? "plans-status-badge" : "plans-note"}>{access.kind === "welcome" ? "Live now"
              : access.kind === "paid" ? "Paid plan in use"
                : profile && access.lapsed ? "Completed" : "Included for new profiles"}</p>
          </li>

          {catalog.map((plan) => {
            const on = access.live && access.planCode === plan.code;
            const asked = pendingCode === plan.code;
            const isRenewTarget = Boolean(renewPlan && renewPlan.code === plan.code);
            return (
              <li key={plan.code} className={`plans-card ${planThemeClass(plan.code)}${plan.featured ? " is-featured" : ""}${on ? " is-active" : ""}`}>
                <div className="plans-card-head">
                  <p className="plans-months">{plan.months} months</p>
                  <span className="plans-marks">
                    {on ? <span className="plans-mark is-live">Active</span> : null}
                    {isRenewTarget ? <span className="plans-mark">Your last plan</span> : null}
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
                ) : isRenewTarget ? (
                  <p className="plans-note">{renewPending ? "Renew pending above" : "Renew above to continue"}</p>
                ) : asked ? (
                  <p className="plans-note">Request pending</p>
                ) : profile ? (
                  <form action={requestPlan}>
                    <input type="hidden" name="plan" value={plan.code} />
                    <input type="hidden" name="profile" value={profile.id} />
                    <button type="submit" className={`plans-btn${plan.featured ? " is-primary" : ""}`}>
                      Request {plan.name}
                    </button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>

        {addons.length ? (
          <ul className="plans-grid">
            {addons.map((plan) => {
              const asked = pendingCode === plan.code;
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
                  ) : asked ? (
                    <p className="plans-note">Request pending</p>
                  ) : !access.live ? (
                    <p className="plans-note">Requires a live plan.</p>
                  ) : profile ? (
                    <form action={requestPlan}>
                      <input type="hidden" name="plan" value={plan.code} />
                      <input type="hidden" name="profile" value={profile.id} />
                      <button type="submit" className="plans-btn is-primary">
                        Request {plan.name}
                      </button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    </PageShell>
  );
}
