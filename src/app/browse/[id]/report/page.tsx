import { reportProfile } from "@/app/app/safety/actions";
import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { displayFirstName } from "@/lib/profile/options";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { BackLink } from "@/components/back-link";
import { btnClose, btnGhost, btnPrimary } from "@/lib/ui/classes";
import { SafetyFlash } from "@/app/browse/safety-flash";
import { redirect } from "next/navigation";

const REASONS = [
  { id: "fake_profile", icon: "🎭", label: "Fake or impersonated" },
  { id: "harassment", icon: "🚫", label: "Harassment or threats" },
  { id: "money_request", icon: "💸", label: "Asked for money" },
  { id: "inappropriate_content", icon: "🔞", label: "Inappropriate content" },
  { id: "marital_status", icon: "💍", label: "Marital-status concern" },
  { id: "other", icon: "💬", label: "Something else" },
];

export default async function ReportProfilePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ safety?: string }>;
}) {
  const { id } = await params;
  const { safety } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect(`/login?next=/browse/${id}/report`);
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  if (lockKind) {
    return (
      <PageShell>
        <BackToAccount />
        <ListingLockPanel kind={lockKind} surface="profile" />
      </PageShell>
    );
  }
  const { data: profile } = await supabase.from("profiles").select("subject_full_name, member_code").eq("id", id).maybeSingle();
  const name = displayFirstName(typeof profile?.subject_full_name === "string" ? profile.subject_full_name : "this member");
  const back = `/browse/${id}`;

  return (
    <PageShell>
      <section className="report-page">
        <BackLink fallback={back} className={`report-back ${btnClose}`}>Close</BackLink>
        <div className="report-card">
          <p className="report-kicker">Confidential · only our safety team sees this</p>
          <h1>Report {name}</h1>
          <p className="report-sub">Tell us what felt off. {name} is never told who reported.</p>
          <SafetyFlash code={safety === "report_error" ? safety : undefined} />
          <form action={reportProfile.bind(null, id)} className="report-form">
            <fieldset>
              <legend>What happened?</legend>
              <div className="report-reasons">
                {REASONS.map((r, i) => (
                  <label key={r.id} className="report-reason">
                    <input type="radio" name="category" value={r.id} defaultChecked={i === 0} />
                    <span><b>{r.icon}</b> {r.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="report-details">
              Details (optional)
              <textarea name="details" maxLength={2000} placeholder="Share only useful context. Never add passwords, OTPs or bank details." />
            </label>
            <div className="report-actions">
              <button type="submit" className={`report-send ${btnPrimary}`}>Send confidential report</button>
              <BackLink fallback={back} className={`report-cancel ${btnGhost}`}>Cancel</BackLink>
            </div>
          </form>
        </div>
      </section>
    </PageShell>
  );
}
