import { SafetyFlash } from "@/app/browse/safety-flash";
import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import Link from "next/link";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { formatIstDate, parseInstant } from "@/lib/time/ist";
import { redirect } from "next/navigation";
import { btnPrimary, cardClass } from "@/lib/ui/classes";

const reportCategories: Record<string, string> = {
  fake_profile: "Fake or impersonated profile",
  harassment: "Harassment or threats",
  money_request: "Asked for money",
  inappropriate_content: "Inappropriate content",
  marital_status: "Marital-status concern",
  other: "Other",
};

const reportStatuses: Record<string, string> = {
  new: "Received",
  in_review: "In review",
  resolved: "Resolved",
  dismissed: "Closed",
};

export default async function SafetyPage({ searchParams }: { searchParams: Promise<{ safety?: string }> }) {
  const { safety } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/safety");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  if (lockKind) {
    return (
      <PageShell>
        <BackToAccount />
        <ListingLockPanel kind={lockKind} surface="safety" />
      </PageShell>
    );
  }
  const { data: reports, error } = await supabase
    .from("safety_reports")
    .select("id, category, status, created_at")
    .eq("reporter_profile_id", working.id)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(20);

  return (
    <PageShell>
      <BackToAccount />
      <div className="sx-stage safety-centre">
        <header className="page-head-panel">
          <p className="browse-kicker">Trust &amp; safety</p>
          <h1>Safety centre</h1>
          <p className="set-lead">Keep conversations on MarriageConnect until you are comfortable. Never share OTPs, UPI PINs, passwords, bank details, or money.</p>
        </header>
        <SafetyFlash code={safety} />
        <p><Link href="/app/blocked" className={btnPrimary}>Blocked profiles</Link></p>
        <section className={`${cardClass} safety-guidance`}>
          <h2>When to report</h2>
          <ul>
            <li>Someone asks for money, financial details, OTPs, or urgent help.</li>
            <li>A profile appears fake, impersonates someone, or shares inappropriate content.</li>
            <li>You experience pressure, harassment, threats, or a serious mismatch in profile facts.</li>
          </ul>
          <p>On a member&apos;s profile, choose <b>Report</b> (the flag) to tell the safety team what happened, or <b>Block</b> to stop seeing each other&apos;s profiles. Blocking does not send a report.</p>
          <Link href="/browse" className={btnPrimary}>Open Discover</Link>
        </section>
        <section className={`${cardClass} safety-urgent`}>
          <p className="browse-kicker">Need help now?</p>
          <h2>Get real-world help first</h2>
          <p>If there is immediate danger, threat, stalking, blackmail, or pressure to meet, stop the conversation and contact local emergency services. MarriageConnect cannot provide emergency response.</p>
          <div className="safety-helplines">
            <a href="tel:112"><b>112</b><span>India emergency response</span></a>
            <a href="tel:181"><b>181</b><span>Women helpline (availability can vary by state)</span></a>
            <a href="tel:1930"><b>1930</b><span>Cyber financial-fraud helpline</span></a>
            <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer"><b>Cybercrime portal</b><span>File a cybercrime report in India</span></a>
          </div>
        </section>
        <section className={`${cardClass} safety-guidance`}>
          <h2>Meet safely, especially for women</h2>
          <ul>
            <li>Keep early conversations in MarriageConnect. Do not share your OTP, address, UPI PIN, bank details, or private documents.</li>
            <li>Tell a trusted family member before meeting. Choose a public place, arrange your own travel, and keep your phone charged.</li>
            <li>Do not send money, invest, or respond to “urgent” financial stories. A genuine match will respect boundaries.</li>
            <li>Block and report anyone who pressures you, becomes abusive, asks for secrecy, or gives inconsistent profile information.</li>
          </ul>
          <p>Reports are confidential. We may restrict or remove accounts after review, but we do not investigate crimes or replace police support.</p>
          <p>If staff pause a chat, hide a profile, or restrict a connection, both sides get a short Alerts update — without desk notes or who filed the report.</p>
        </section>
        <section className={`${cardClass} safety-reports min-w-0`}>
          <h2>Your confidential reports</h2>
          {error ? (
            <p className="safety-flash is-warn" role="status">Your reports could not load. <Link href="/app/safety">Try again</Link></p>
          ) : reports?.length ? (
            <>
              {reports.length === 20 ? <p>Showing your 20 most recent reports.</p> : null}
              <ul>
                {reports.map((report) => {
                  const at = parseInstant(report.created_at);
                  return (
                    <li key={report.id}>
                      {reportCategories[report.category] ?? "Report"} · {reportStatuses[report.status] ?? "Status unavailable"}
                      {at ? <> · <time dateTime={at.toISOString()}>{formatIstDate(at)}</time></> : null}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <p>You have not sent a report.</p>}
        </section>
      </div>
    </PageShell>
  );
}
