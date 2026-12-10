import type { SupabaseClient } from "@supabase/supabase-js";
import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { Suspense } from "react";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { redirect } from "next/navigation";
import { appealVerification, requestVerification, withdrawVerification } from "@/app/app/verification/actions";
import { VerificationSubmit } from "@/app/app/verification/verification-submit";
import { VerifyDrop } from "@/app/app/verification/verify-drop";
import { createServiceClient } from "@/lib/supabase/server";
import { EVIDENCE_RETENTION_NOTICE, evidenceFolder, readEvidenceNames } from "@/lib/verification/evidence";
import { EVIDENCE_MAX_FILES } from "@/lib/verification/evidence-rules";
import { readMemberVerification, REVIEW_NOTICES } from "@/lib/verification/member-cases";
import {
  verificationAwaitingDecision,
  verificationNeedsUpload,
  verificationStep,
} from "@/lib/verification/member-steps";
import { btnGhost, btnPrimary, cardClass } from "@/lib/ui/classes";

const STATUS_LABEL: Record<string, string> = {
  requested: "Requested",
  in_review: "In review",
  appealed: "Appealed",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

const STEPS = ["Request", "Upload", "Review", "Decision"];

async function VerificationCases({ supabase, profileId, memberId }: {
  supabase: SupabaseClient;
  profileId: string;
  memberId: string;
}) {
  const state = await readMemberVerification(supabase, profileId, memberId);
  if (!state) return (
    <>
      <h2>Your requests</h2>
      <p className="verify-note" role="alert">
        We couldn’t load your verification requests. Refresh this page to try again.
      </p>
    </>
  );
  const { shown: item, hasOpenCase, canRequest, canAppeal } = state;
  const store = hasOpenCase ? createServiceClient() : null;
  const evidence = store && item
    ? await readEvidenceNames(store, evidenceFolder(profileId, item.id)).catch(() => null)
    : null;
  const files = evidence?.names?.length ?? null;
  const step = item ? verificationStep(item.status, files) : null;
  const needsUpload = item ? verificationNeedsUpload(item.status, files) : false;
  const awaitingDecision = item ? verificationAwaitingDecision(item.status, files) : false;
  const canAddMore =
    awaitingDecision && files != null && files > 0 && files < EVIDENCE_MAX_FILES;
  return (
    <>
      <h2>Identity check</h2>
      {hasOpenCase ? (
        <p className="verify-safe">One review is already in progress. It has to be decided or withdrawn before you can request another.</p>
      ) : canRequest ? (
        <div className="public-card-grid">
          <form action={requestVerification} className={cardClass}>
            <input type="hidden" name="profile_id" value={profileId} />
            <h3>Identity check</h3>
            <p>One government photo ID to confirm name, age and date of birth (Aadhaar with number masked, passport, or driving licence). Keep only the last 4 digits visible.</p>
            <VerificationSubmit className={btnPrimary} pendingLabel="Requesting…">Request review</VerificationSubmit>
          </form>
        </div>
      ) : null}

      <h2>Your requests</h2>
      {item ? (
        <ul className="verify-cases" role="list">
          <li key={item.id} className={`${cardClass} verify-case`}>
            <div className="verify-case-head">
              <b>{item.document_type.charAt(0).toUpperCase() + item.document_type.slice(1)} check</b>
              <span className="verify-status">{STATUS_LABEL[item.status] ?? item.status.replace(/_/g, " ")}</span>
            </div>
            {step !== null ? (
              <ol className="verify-steps" role="list" aria-label="Review progress">
                {STEPS.map((label, index) => (
                  <li
                    key={label}
                    className={index < step ? "is-done" : index === step ? "is-now" : undefined}
                    aria-current={index === step ? "step" : undefined}
                  >
                    {label}
                  </li>
                ))}
              </ol>
            ) : null}
            {item.status === "rejected" && item.rejection_reason ? <p className="verify-note">Reason: {item.rejection_reason}</p> : null}
            {item.status === "approved" ? <p className="verify-note is-ok">Verified. {EVIDENCE_RETENTION_NOTICE} Re-check due {item.recheck_due_at ? new Date(item.recheck_due_at).toLocaleDateString("en-IN") : "in 2 years"}.</p> : null}
            {hasOpenCase ? (
              <>
                {awaitingDecision ? (
                  <p className="verify-note is-ok" role="status">
                    Document received. Our team will review it within 3 working days.
                    {canAddMore ? ` You can still add another page (${files} of ${EVIDENCE_MAX_FILES}).` : ""}
                  </p>
                ) : null}
                {needsUpload || canAddMore ? (
                  <VerifyDrop caseId={item.id} uploaded={files} />
                ) : null}
                <form action={withdrawVerification} className="verify-case-actions">
                  <input type="hidden" name="case_id" value={item.id} />
                  <VerificationSubmit className={btnGhost} pendingLabel="Withdrawing…">Withdraw this review</VerificationSubmit>
                </form>
              </>
            ) : null}
            {canAppeal ? (
              <form action={appealVerification} className="verify-case-actions">
                <input type="hidden" name="case_id" value={item.id} />
                <label>
                  Why should this be looked at again? (Optional)
                  <textarea name="note" maxLength={300} rows={3} placeholder="A short note is enough." />
                </label>
                <VerificationSubmit className={btnPrimary} pendingLabel="Sending appeal…">Appeal</VerificationSubmit>
              </form>
            ) : null}
          </li>
        </ul>
      ) : (
        <p className="verify-safe">No requests yet.</p>
      )}
    </>
  );
}

export default async function MemberVerificationPage({ searchParams }: { searchParams: Promise<{ review?: string | string[] }> }) {
  const { review } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/verification");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  if (lockKind) {
    return (
      <PageShell>
        <BackToAccount />
        <ListingLockPanel kind={lockKind} surface="verification" />
      </PageShell>
    );
  }
  const notice = typeof review === "string" && Object.hasOwn(REVIEW_NOTICES, review)
    ? REVIEW_NOTICES[review as keyof typeof REVIEW_NOTICES]
    : null;
  return (
    <PageShell><BackToAccount />
      <section className="sx-stage public-stage verify-page">
        <div className="verify-panel">
          <p className="browse-kicker">Optional trust checks</p>
          <h1>Verification</h1>
          <ol className="verify-how" role="list">
            <li><b>1 · Request</b><span>Start the identity check below.</span></li>
            <li><b>2 · Upload</b><span>Add your document on the request.</span></li>
            <li><b>3 · Review</b><span>An admin checks it privately within 3 working days.</span></li>
            <li><b>4 · Decision</b><span>You get a badge, or a reason and a way to appeal.</span></li>
          </ol>
          <p className="verify-safe">{EVIDENCE_RETENTION_NOTICE} Never share ID, bank details, passwords or OTPs in chat.</p>
          {notice ? (
            <p id="verification-feedback" tabIndex={-1} role={notice.ok ? "status" : "alert"} className={`verify-note${notice.ok ? " is-ok" : ""}`}>
              {notice.text}
            </p>
          ) : null}

          <Suspense fallback={<p className="verify-safe" role="status">Loading your requests…</p>}>
            <VerificationCases supabase={supabase} profileId={working.id} memberId={me.id} />
          </Suspense>
        </div>
      </section>
    </PageShell>
  );
}
