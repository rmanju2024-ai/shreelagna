import { createServiceClient } from "@/lib/supabase/server";

export const EVIDENCE_BUCKET = "verification-evidence";
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_MAX_FILES = 3;
export { EVIDENCE_RETENTION_DAYS, EVIDENCE_RETENTION_NOTICE } from "@/lib/verification/copy";
export const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/pjpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** Phone cameras often send an empty type or image/jpg. The file name is the fallback. */
export function evidenceExtension(file: { type?: string; name?: string }): string | null {
  const type = String(file.type ?? "").toLowerCase();
  if (EVIDENCE_TYPES[type]) return EVIDENCE_TYPES[type];
  const ext = String(file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png") return "png";
  if (ext === "pdf") return "pdf";
  if (ext === "heic") return "heic";
  if (ext === "heif") return "heif";
  return null;
}

export function evidenceDeleteAfter(from = new Date()) {
  return from.toISOString();
}

async function removeFolder(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  profileId: string,
  caseId: string,
) {
  const folder = evidenceFolder(profileId, caseId);
  const listed = await store.storage.from(EVIDENCE_BUCKET).list(folder);
  const paths = (listed.data ?? [])
    .map((file) => file.name)
    .filter((name) => name && name !== ".emptyFolderPlaceholder")
    .map((name) => `${folder}/${name}`);
  if (paths.length) await store.storage.from(EVIDENCE_BUCKET).remove(paths);
}

export async function deleteCaseEvidence(
  store: NonNullable<Awaited<ReturnType<typeof evidenceStore>>>,
  profileId: string,
  caseId: string,
) {
  await removeFolder(store, profileId, caseId);
}

/** Private bucket: nothing here is ever public; the desk reads files through short-lived signed links. */
export async function evidenceStore() {
  const db = createServiceClient();
  if (!db) return null;
  try {
    await db.storage.createBucket(EVIDENCE_BUCKET, { public: false, fileSizeLimit: EVIDENCE_MAX_BYTES });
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
