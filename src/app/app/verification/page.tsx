import { BackToAccount } from "@/components/back-to-account";
import { Suspense } from "react";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { redirect } from "next/navigation";
import { appealVerification, requestVerification, withdrawVerification } from "@/app/app/verification/actions";
import { VerifyDrop } from "@/app/app/verification/verify-drop";
import { EVIDENCE_BUCKET, EVIDENCE_RETENTION_NOTICE, evidenceFolder, evidenceStore } from "@/lib/verification/evidence";
import { UPLOAD_NOTES } from "@/lib/verification/evidence-rules";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";

const STATUS_LABEL: Record<string, string> = {
  requested: "Requested",
  in_review: "In review",
  appealed: "Appeal",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

const IN_PROGRESS = ["requested", "in_review", "appealed"];

const KINDS = [
  {
    id: "identity",
    title: "Identity check",
    accepts:
      "One government photo ID to confirm name, age and date of birth (Aadhaar with number masked, passport, or driving licence). Keep only the last 4 digits visible.",
  },
] as const;

const STEPS = ["Request", "Upload", "Review", "Decision"];

const NOTES = UPLOAD_NOTES;

function stepOf(status: string, files: number) {
  if (status === "approved" || status === "rejected" || status === "expired") return 3;
  if (status === "in_review" || status === "appealed") return 2;
  return files ? 2 : 1;
}

async function VerificationCases({ profileId }: { profileId: string }) {
  const { supabase } = await getAuth();
  if (!supabase) return null;
  const { data: cases } = await supabase
    .from("profile_verification_cases")
    .select("id, document_type, status, created_at, recheck_due_at, rejection_reason")
    .eq("profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(20);
  const openCase =
    (cases ?? []).find((item) => item.status === "in_review" || item.status === "appealed")
    ?? (cases ?? []).find((item) => item.status === "requested");
  const shown = openCase ? [openCase] : (cases ?? []).slice(0, 1);
  const store = shown.length ? await evidenceStore() : null;
  const counts = store
    ? await Promise.all(
        shown.map(async (item) => {
          try {
            const listed = await store.storage.from(EVIDENCE_BUCKET).list(evidenceFolder(profileId, item.id));
            const count = (listed.data ?? []).filter((row) => row.name && row.name !== ".emptyFolderPlaceholder").length;
            return [item.id, count] as const;
          } catch {
            return [item.id, 0] as const;
          }
        }),
      )
    : [];
  const fileCount = new Map(counts);
  return (
    <>
      <h2>Your requests</h2>
      {shown.length ? (
        <ul className="verify-cases">
          {shown.map((item) => {
            const files = fileCount.get(item.id) ?? 0;
            const step = stepOf(item.status, files);
            const open = ["requested", "in_review", "appealed"].includes(item.status);
            return (
              <li key={item.id} className={`${cardClass} verify-case`}>
                <div className="verify-case-head">
                  <b>{item.document_type[0].toUpperCase() + item.document_type.slice(1)} check</b>
                  <span className="verify-status">{STATUS_LABEL[item.status] ?? item.status.replace(/_/g, " ")}</span>
                </div>
                <ol className="verify-steps" aria-label="Progress">
                  {STEPS.map((label, index) => (
                    <li key={label} className={index < step ? "is-done" : index === step ? "is-now" : undefined}>{label}</li>
                  ))}
                </ol>
                {item.status === "rejected" && item.rejection_reason ? <p className="verify-note">Reason: {item.rejection_reason}</p> : null}
                {item.status === "approved" ? <p className="verify-note is-ok">Verified. {EVIDENCE_RETENTION_NOTICE} Re-check due {item.recheck_due_at ? new Date(item.recheck_due_at).toLocaleDateString("en-IN") : "in 2 years"}.</p> : null}
                {open ? <VerifyDrop caseId={item.id} uploaded={files} /> : null}
                {open ? (
                  <form action={withdrawVerification} className="verify-case-actions">
                    <input type="hidden" name="case_id" value={item.id} />
                    <button className={btnGhost}>Withdraw this review</button>
                  </form>
                ) : null}
                {item.status === "rejected" ? (
                  <form action={appealVerification} className="verify-case-actions">
                    <input type="hidden" name="case_id" value={item.id} />
                    <label>
                      Why should this be looked at again?
                      <textarea name="note" maxLength={300} rows={3} placeholder="Optional. A short note is enough." />
                    </label>
                    <button className={btnPrimary}>Appeal</button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="verify-safe">No requests yet.</p>
      )}
    </>
  );
}

export default async function MemberVerificationPage({ searchParams }: { searchParams: Promise<{ upload?: string }> }) {
  const { upload } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/verification");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const { data: held } = await supabase
    .from("profile_verification_cases")
    .select("id, status")
    .eq("profile_id", working.id)
    .eq("document_type", "identity")
    .order("created_at", { ascending: false })
    .limit(1);
  const latestStatus = held?.[0]?.status ?? "";
  const identityOpen = IN_PROGRESS.includes(latestStatus);
  const showRequest = !identityOpen && latestStatus !== "rejected";
  return (
    <PageShell><BackToAccount />
      <section className="sx-stage public-stage verify-page">
        <div className="verify-panel">
          <p className="browse-kicker">Optional trust checks</p>
          <h1>Verification</h1>
          <ol className="verify-how">
            <li><b>1 · Request</b><span>Start the identity check below.</span></li>
            <li><b>2 · Upload</b><span>Add your document on the request.</span></li>
            <li><b>3 · Review</b><span>An admin checks it privately within 3 working days.</span></li>
            <li><b>4 · Decision</b><span>You get a badge, or a reason and a way to appeal.</span></li>
          </ol>
          <p className="verify-safe">{EVIDENCE_RETENTION_NOTICE} Never share ID, bank details, passwords or OTPs in chat.</p>
          {upload && NOTES[upload] ? <p className={`verify-note${upload === "ok" ? " is-ok" : ""}`}>{NOTES[upload]}</p> : null}

          <h2>Identity check</h2>
          {identityOpen ? (
            <p className="verify-safe">One review is already in progress. It has to be decided or withdrawn before you can request another.</p>
          ) : showRequest ? (
            <div className="public-card-grid">
              {KINDS.map((kind) => (
                <form key={kind.id} action={requestVerification} className={cardClass}>
                  <input type="hidden" name="document_type" value={kind.id} />
                  <input type="hidden" name="profile_id" value={working.id} />
                  <h3>{kind.title}</h3>
                  <p>{kind.accepts}</p>
                  <button className={btnPrimary}>Request review</button>
                </form>
              ))}
            </div>
          ) : null}

          <Suspense fallback={<p className="verify-safe">Loading your requests…</p>}>
            <VerificationCases profileId={working.id} />
          </Suspense>
        </div>
      </section>
    </PageShell>
  );
}
