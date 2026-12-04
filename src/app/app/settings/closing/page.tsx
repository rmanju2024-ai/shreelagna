import { BackToAccount } from "@/components/back-to-account";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { PageHero } from "@/components/page-hero";
import { MarriageFixedForm } from "@/app/app/profiles/marriage-fixed-form";
import { ProfileDeleteControl } from "@/app/app/profiles/profile-delete-control";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { displayFirstName } from "@/lib/profile/options";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import Link from "next/link";
import { redirect } from "next/navigation";

export default async function ProfileClosingPage() {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/settings/closing");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, status, subject_full_name, member_code")
    .eq("id", working.id)
    .eq("created_by", me.id)
    .maybeSingle();
  if (!profile) redirect("/app");
  const label = [displayFirstName(profile.subject_full_name ?? ""), profile.member_code].filter(Boolean).join(" · ");

  return (
    <PageShell>
      <BackToAccount />
      <div className="settings-page sx-stage">
        <PageHero kicker="Account" title="This profile" sub={label || "The profile in use"} motto={false} />
        <p className="set-note">
          <Link href="/app/account">Back to account</Link>
        </p>
        <MarriageFixedForm profileId={profile.id} already={profile.status === "married"} />
        {me.role === "admin" ? null : (
          <section className="settings-danger-zone">
            <h3>Delete profile</h3>
            <p>Use this only if you want this profile removed. Marriage fixed keeps it so we can greet you.</p>
            <ProfileDeleteControl profileId={profile.id} />
          </section>
        )}
        <section className="faq-block" aria-labelledby="closing-faq-title">
          <h2 id="closing-faq-title">FAQs</h2>
          <div className="faq-list">
            <details className="faq-item">
              <summary>What does Marriage fixed do?</summary>
              <p>The profile leaves Discover. We keep it so we can greet you. If you add the other member ID, and you both accepted here, that profile leaves Discover too.</p>
            </details>
            <details className="faq-item">
              <summary>What does Delete do?</summary>
              <p>Delete removes this profile. Use it only when you do not want it kept. Marriage fixed is the choice when the wedding is settled and you still want a greeting.</p>
            </details>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
