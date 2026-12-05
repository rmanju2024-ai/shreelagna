import { createServiceClient } from "@/lib/supabase/server";
import { EVIDENCE_MAX_BYTES } from "@/lib/verification/evidence-rules";

export const EVIDENCE_BUCKET = "verification-evidence";
export { EVIDENCE_RETENTION_DAYS, EVIDENCE_RETENTION_NOTICE } from "@/lib/verification/copy";
export { EVIDENCE_MAX_BYTES, EVIDENCE_MAX_FILES, EVIDENCE_TYPES, evidenceExtension, evidenceFileProblem } from "@/lib/verification/evidence-rules";

export function evidenceDeleteAfter(from = new Date()) {
  return from.toISOString();
}

export async function readEvidenceNames(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  folder: string,
) {
  const { data, error } = await store.storage.from(EVIDENCE_BUCKET).list(folder, { limit: 100 });
  if (error || !data) return { names: null, error };
  return {
    names: data.map((file) => file.name).filter((name) => name && name !== ".emptyFolderPlaceholder"),
    error: null,
  };
}

async function removeFolder(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  profileId: string,
  caseId: string,
) {
  const folder = evidenceFolder(profileId, caseId);
  const { names } = await readEvidenceNames(store, folder);
  if (!names) return false;
  if (!names.length) return true;
  const { error } = await store.storage.from(EVIDENCE_BUCKET).remove(names.map((name) => `${folder}/${name}`));
  return !error;
}

export async function deleteCaseEvidence(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  profileId: string,
  caseId: string,
) {
  return removeFolder(store, profileId, caseId);
}

/** Private bucket: the Desk serves files through its staff-only download route. */
export async function evidenceStore() {
  const db = createServiceClient();
  if (!db) return null;
  try {
    const bucket = {
      public: false,
      fileSizeLimit: EVIDENCE_MAX_BYTES,
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/heic", "image/heif"],
    };
    const existing = await db.storage.getBucket(EVIDENCE_BUCKET);
    if (existing.error) {
      if (existing.error.status !== 404 && String(existing.error.statusCode) !== "404") return null;
      const created = await db.storage.createBucket(EVIDENCE_BUCKET, bucket);
      if (created.error) {
        const concurrent = await db.storage.getBucket(EVIDENCE_BUCKET);
        if (concurrent.error || concurrent.data.public) return null;
      }
    } else if (existing.data.public) {
      const secured = await db.storage.updateBucket(EVIDENCE_BUCKET, bucket);
      if (secured.error) return null;
    }
    return db;
  } catch {
    return null;
  }
}

export function evidenceFolder(profileId: string, caseId: string) {
  return `${profileId}/${caseId}`;
}

type EvidenceStore = NonNullable<ReturnType<typeof createServiceClient>>;
type CleanupCase = { case_id: string; profile_id: string; version: string };
const CLOSED = ["approved", "rejected", "expired", "withdrawn"];

export async function cleanClosedCaseEvidence(store: EvidenceStore, item: CleanupCase) {
  const folder = evidenceFolder(item.profile_id, item.case_id);
  const { names } = await readEvidenceNames(store, folder);
  if (!names) return false;
  const atVersion = () => store.from("profile_verification_cases")
    .select("id").eq("id", item.case_id).eq("updated_at", item.version)
    .in("status", CLOSED).is("evidence_cleaned_at", null).maybeSingle();
  // Capture the exact object names before checking the version. An appeal or
  // reopen during the list invalidates the cleanup, and new uploads use new names.
  const { data: current, error } = await atVersion();
  if (error || !current) return false;
  if (names.length) {
    const removed = await store.storage.from(EVIDENCE_BUCKET).remove(names.map((name) => `${folder}/${name}`));
    if (removed.error) return false;
  }
  const marked = await store.from("profile_verification_cases")
    .update({ evidence_cleaned_at: new Date().toISOString(), evidence_cleanup_retry_at: null })
    .eq("id", item.case_id).eq("updated_at", item.version).in("status", CLOSED);
  return !marked.error;
}

export async function purgeExpiredEvidence(store: EvidenceStore) {
  const { data, error } = await store.rpc("lease_verification_evidence_cleanup");
  if (error) return; // A deployment may still be applying the migration.
  const due = (data ?? []) as CleanupCase[];
  await Promise.allSettled(due.map((item) => cleanClosedCaseEvidence(store, item)));
}
