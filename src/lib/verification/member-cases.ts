import type { SupabaseClient } from "@supabase/supabase-js";

export const OPEN_VERIFICATION_STATUSES = ["requested", "in_review", "appealed"] as const;

export function isOpenVerification(status: string) {
  return OPEN_VERIFICATION_STATUSES.some((open) => open === status);
}

const CASE_FIELDS = "id, document_type, status, recheck_due_at, rejection_reason";

// Bound both branches at the database and read them in one snapshot. An appeal
// reopens its original row, so "newest case" alone cannot tell us whether one is open.
export async function readMemberVerification(db: SupabaseClient, profileId: string, memberId: string) {
  const { data, error } = await db
    .from("profiles")
    .select(
      `open_cases:profile_verification_cases!profile_verification_cases_profile_id_fkey(${CASE_FIELDS}),identity_cases:profile_verification_cases!profile_verification_cases_profile_id_fkey(${CASE_FIELDS})` as const,
    )
    .eq("id", profileId)
    .eq("created_by", memberId)
    .eq("open_cases.requested_by", memberId)
    .in("open_cases.status", OPEN_VERIFICATION_STATUSES)
    .order("created_at", { ascending: false, referencedTable: "open_cases" })
    .order("id", { ascending: false, referencedTable: "open_cases" })
    .limit(1, { referencedTable: "open_cases" })
    .eq("identity_cases.requested_by", memberId)
    .eq("identity_cases.document_type", "identity")
    .order("updated_at", { ascending: false, referencedTable: "identity_cases" })
    .order("created_at", { ascending: false, referencedTable: "identity_cases" })
    .order("id", { ascending: false, referencedTable: "identity_cases" })
    .limit(1, { referencedTable: "identity_cases" })
    .maybeSingle();

  if (error || !data) return null;
  const openCase = data.open_cases[0];
  const shown = openCase ?? data.identity_cases[0] ?? null;
  const canAppeal = !openCase && shown?.status === "rejected";
  return { shown, hasOpenCase: Boolean(openCase), canRequest: !openCase && !canAppeal, canAppeal };
}

export const REVIEW_NOTICES = {
  requested: { ok: true, text: "Review requested. Upload your document below to send it for review." },
  appealed: { ok: true, text: "Appeal sent. Your review has reopened." },
  withdrawn: { ok: true, text: "Review withdrawn." },
  cleanup: { ok: false, text: "Review withdrawn, but we couldn’t confirm document removal. Contact support for help." },
  busy: { ok: false, text: "A review is already open. It must be decided or withdrawn first." },
  stale: { ok: false, text: "This action is no longer available. Check the current request below." },
  auth: { ok: false, text: "Your session couldn’t be verified. Sign in again and retry." },
  failed: { ok: false, text: "We couldn’t make that change. Check the current request and try again." },
} as const;
