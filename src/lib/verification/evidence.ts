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

/** Private bucket: nothing here is ever public; the desk reads files through short-lived signed links. */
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
    if (existing.error) await db.storage.createBucket(EVIDENCE_BUCKET, bucket);
    else await db.storage.updateBucket(EVIDENCE_BUCKET, bucket);
  } catch {
    /* The bucket already exists. */
  }
  return db;
}

export function evidenceFolder(profileId: string, caseId: string) {
  return `${profileId}/${caseId}`;
}

/** Files for one case. Storage list can come back empty; the objects table is the fallback. */
export async function listEvidencePaths(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  profileId: string,
  caseId: string,
): Promise<string[]> {
  const folder = evidenceFolder(profileId, caseId);
  const listed = await store.storage.from(EVIDENCE_BUCKET).list(folder, { limit: 100 });
  const fromList = (listed.data ?? [])
    .map((file) => file.name)
    .filter((name) => name && name !== ".emptyFolderPlaceholder")
    .map((name) => `${folder}/${name}`);
  if (fromList.length) return fromList;
  try {
    const table = await store.schema("storage").from("objects").select("name").eq("bucket_id", EVIDENCE_BUCKET).like("name", `${folder}/%`);
    return ((table.data ?? []) as { name?: string }[])
      .map((row) => String(row.name ?? ""))
      .filter((name) => name.startsWith(`${folder}/`));
  } catch {
    return fromList;
  }
}

export async function purgeExpiredEvidence(store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>) {
  const now = new Date().toISOString();
  const { data: due } = await store
    .from("profile_verification_cases")
    .select("id, profile_id")
    .in("status", ["approved", "rejected", "expired"])
    .lte("evidence_delete_after", now)
    .limit(40);
  for (const item of due ?? []) {
    await removeFolder(store, item.profile_id, item.id);
  }
}
