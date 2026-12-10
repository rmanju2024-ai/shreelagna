import { Suspense } from "react";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { AccountHubView, type AccountProfileChip } from "@/app/app/account/account-hub-view";
import AccountLoading from "@/app/app/account/loading";
import { accountProfileName } from "@/lib/account/hub";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { isOpenTicket } from "@/lib/desk/tickets";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { planHeaderMarks } from "@/lib/membership/account-plan";
import { SALE_PLANS } from "@/lib/membership/catalog";
import { fetchPendingPlanCode, fetchPlanByCode, loadInterestQuota, loadMembership } from "@/lib/membership/load";
import { workingProfileId } from "@/lib/profile/working-profile";
import { createServiceClient } from "@/lib/supabase/server";
import { isStaffRole } from "@/lib/desk/access";
import { redirect } from "next/navigation";

/** Sync shell — hub data streams under the account opening state. */
export default function AccountHubPage() {
  return (
    <PageShell>
      <Suspense fallback={<AccountLoading />}>
        <AccountHubBody />
      </Suspense>
    </PageShell>
  );
}

/** Resolved hub tree for tests and the Suspense body. */
export async function AccountHubBody() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/account");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const staff = isStaffRole(me.role);
  const db = createServiceClient() ?? supabase;

  // Profiles, tickets, and membership for the active profile start together.
  const selectedHint = me.active_profile_id;
  const [mine, requests, earlyAccess, earlyPending] = await Promise.all([
    staff
      ? Promise.resolve(null)
      : supabase.from("profiles").select("id, subject_full_name, surname, created_at, status").eq("created_by", me.id),
    staff ? Promise.resolve([]) : loadMemberSupportRequests(supabase, false).catch(() => []),
    !staff && selectedHint
      ? loadMembership(db, me, { id: selectedHint }).catch(() => null)
      : Promise.resolve(null),
    !staff && selectedHint
      ? fetchPendingPlanCode(db, me.id, selectedHint, { throwOnError: true }).catch(() => undefined)
      : Promise.resolve(null),
  ]);

  const rows = mine?.data ?? [];
  const selectedId = workingProfileId(me.active_profile_id, rows.map(({ id }) => id));
  const selected = rows.find(({ id }) => id === selectedId) as
    | { id: string; subject_full_name?: string | null; surname?: string | null; status?: string | null }
    | undefined;
  const profile: AccountProfileChip | null = staff || mine?.error ? null
    : selected ? {
        label: accountProfileName(selected),
        ...(rows.length > 1 ? { href: "/?pick=1", switchable: true } : {}),
      }
    : rows.length ? { label: "Choose a profile", href: "/?pick=1" }
    : { label: "Create a profile", href: "/app/profiles/new?from=account" };

  const reuseEarly = Boolean(selected && selectedHint && selected.id === selectedHint);
  const [access, pendingCode] = await Promise.all([
    staff
      ? loadMembership(db, me).catch(() => null)
      : !selected
        ? Promise.resolve(null)
        : reuseEarly && earlyAccess
          ? Promise.resolve(earlyAccess)
          : loadMembership(db, me, selected),
    staff || !selected
      ? Promise.resolve(null)
      : reuseEarly
        ? Promise.resolve(earlyPending)
        : fetchPendingPlanCode(db, me.id, selected.id, { throwOnError: true }).catch(() => undefined),
  ]);

  const knownPlan = access?.planCode ? SALE_PLANS.find((plan) => plan.code === access.planCode) : null;
  const [pending, quota] = await Promise.all([
    pendingCode ? fetchPlanByCode(db, pendingCode).catch(() => null) : Promise.resolve(null),
    selected && access?.live
      ? (knownPlan
          ? loadInterestQuota(db, me, access, [selected.id], [knownPlan])
          : loadInterestQuota(db, me, access, [selected.id]))
      : Promise.resolve(null),
  ]);

  const planMarks = access ? planHeaderMarks({
    access,
    pendingName: pending ? pending.name : pendingCode ? "Plan request" : null,
    used: quota?.used ?? null,
    limit: quota?.limit ?? null,
  }) : [];

  return (
    <AccountHubView
      profile={profile}
      planMarks={planMarks}
      live={Boolean(access?.live)}
      staff={staff}
      openRequests={requests.filter(({ status }) => isOpenTicket(status)).length}
      loadFailed={Boolean(mine?.error) || pendingCode === undefined}
      listingStatus={selected?.status ?? null}
    />
  );
}
