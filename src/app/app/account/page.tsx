import Link from "next/link";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { HouseCrest } from "@/components/house-crest";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { ACCOUNT_GROUPS, accountInboxCounts, accountOwnerName } from "@/lib/account/hub";
import { loadMemberSupportRequests } from "@/lib/desk/member-requests";
import { isOpenTicket } from "@/lib/desk/tickets";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { planByCode } from "@/lib/membership/catalog";
import { planHeaderMarks, type PlanMark } from "@/lib/membership/account-plan";
import { fetchPendingPlanCode, fetchPlans, loadInterestQuota, loadWorkingMembership } from "@/lib/membership/load";
import { unreadLabel } from "@/lib/match/chat-ui";
import { unreadNoticeBadge } from "@/lib/notices/unread-badge";
import { createServiceClient } from "@/lib/supabase/server";
import { isStaffRole } from "@/lib/desk/access";
import { redirect } from "next/navigation";

function AccountHubHead({
  live,
  planMarks,
  ownerName,
}: {
  live: boolean;
  planMarks: PlanMark[];
  ownerName: string | null;
}) {
  return (
    <header className="account-hub-head" aria-label="Account overview">
      <div className="account-hub-id">
        <div className="account-hub-title-row">
          <span className="account-hub-crest" aria-hidden>
            <HouseCrest />
          </span>
          <h1>Account hub</h1>
        </div>
        {ownerName ? (
          <p className="account-hub-owner">
            <span>Profile</span>
            <strong>{ownerName}</strong>
          </p>
        ) : null}
      </div>
      {planMarks.length ? (
        <Link href="/app/plans" className="account-pulse-plan">
          <p className="browse-kicker">{live ? "Current plan" : "Membership"}</p>
          <ul>
            {planMarks.map((mark) => (
              <li key={mark.id} className={`is-${mark.tone}${mark.id === "days" ? " is-days" : ""}`}>
                <span>{mark.hint}</span>
                <strong>{mark.text}</strong>
              </li>
            ))}
          </ul>
          <small>{live ? "Profiles used = unique profiles you viewed or sent interest to." : "View plans"}</small>
        </Link>
      ) : null}
    </header>
  );
}

export default async function AccountHubPage() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/account");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const db = createServiceClient() ?? supabase;
  const [workingMem, mineRows, plans, inbox, requests] = await Promise.all([
    loadWorkingMembership(db, me),
    db.from("profiles").select("id, subject_full_name, surname").eq("created_by", me.id),
    fetchPlans(db),
    unreadNoticeBadge(me.id).catch(() => ({ chatUnread: 0, alertUnread: 0, likesPending: 0 })),
    loadMemberSupportRequests(db, { id: me.id || user.id, email: me.email ?? user.email }).catch(() => []),
  ]);
  const access = workingMem.access;
  const [pendingCode, quota] = await Promise.all([
    fetchPendingPlanCode(db, me.id, workingMem.profileId),
    access.live ? loadInterestQuota(db, me, access, workingMem.profileId ? [workingMem.profileId] : [], plans) : null,
  ]);
  const ownerName = accountOwnerName(mineRows.data ?? [], me.active_profile_id, me.display_name);
  const inboxCounts: Record<string, number> = {
    ...accountInboxCounts(inbox),
    "/about?tab=requests": requests.filter((row) => isOpenTicket(row.status)).length,
  };
  const pending = planByCode(pendingCode, plans.filter((plan) => plan.forSale));
  const planMarks = planHeaderMarks({
    access,
    pendingName: pending?.name ?? null,
    used: quota?.used ?? 0,
    limit: quota?.limit ?? null,
  });
  return (
    <PageShell>
      <main className="account-hub sx-stage">
        <AccountHubHead live={access.live} planMarks={planMarks} ownerName={isStaffRole(me.role) ? null : ownerName} />
        {isStaffRole(me.role) ? null : (
        <div className="account-hub-board">
          {ACCOUNT_GROUPS.map((group) => (
            <section id={group.id} key={group.id} className="account-hub-panel">
              <header className="account-hub-panel-head">
                <p className="account-hub-section-kicker">{group.kicker}</p>
                <h2>
                  <FieldMark label={group.mark} />
                  {group.title}
                </h2>
              </header>
              <ul className="account-hub-list">
                {group.items.map((item) => {
                  const count = inboxCounts[item.href] ?? 0;
                  const mark = unreadLabel(count);
                  return (
                    <li key={item.href}>
                      <Link href={item.href} className="account-hub-row">
                        <em className="account-hub-ico" aria-hidden>
                          <FieldMark label={item.mark} />
                        </em>
                        <span className="account-hub-row-copy">
                          <strong>{item.title}</strong>
                          <small>{item.text}</small>
                        </span>
                        {mark ? <b className="account-hub-badge">{mark}</b> : null}
                        <span className="account-hub-go" aria-hidden>
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        )}
      </main>
    </PageShell>
  );
}
