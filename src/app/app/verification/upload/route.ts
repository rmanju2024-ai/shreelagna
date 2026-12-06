import { revalidatePath } from "next/cache";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
import {
  EVIDENCE_BUCKET,
  EVIDENCE_MAX_FILES,
  evidenceExtension,
  evidenceFileProblem,
  evidenceFolder,
  evidenceStore,
  readEvidenceNames,
} from "@/lib/verification/evidence";
import { storageFailureCode } from "@/lib/verification/evidence-rules";
import { isOpenVerification } from "@/lib/verification/member-cases";

function reply(code: string) {
  const ok = code === "ok";
  const status = ok ? 200 : code === "auth" ? 401 : code === "size" ? 413
    : code === "closed" ? 409 : code === "unavailable" || code === "storage" ? 503 : 400;
  return Response.json({ ok, code }, { status });
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply("missing");
  }
  try {
    const caseId = String(form.get("case_id") ?? "");
    const file = form.get("file");
    if (!caseId || !file || typeof file === "string") return reply("missing");
    const problem = evidenceFileProblem(file);
    if (problem) return reply(problem);
    const extension = evidenceExtension(file);
    if (!extension) return reply("type");

    const { supabase, user } = await getAuth();
    if (!supabase || !user) return reply("auth");
    const me = await ensureAppUser(supabase, user);
    if (!me) return reply("auth");
    const readCase = () => supabase
      .from("profile_verification_cases")
      .select("id, profile_id, status")
      .eq("id", caseId)
      .eq("requested_by", me.id)
      .maybeSingle();
    const { data: item, error } = await readCase();
    if (error) return reply("storage");
    if (!item || !isOpenVerification(item.status)) return reply("closed");

    const store = await evidenceStore();
    if (!store) return reply("unavailable");
    const folder = evidenceFolder(item.profile_id, item.id);
    const { names, error: listError } = await readEvidenceNames(store, folder);
    if (!names) return reply(listError ? storageFailureCode(listError.message) : "storage");
    if (names.length >= EVIDENCE_MAX_FILES) return reply("limit");

    const path = `${folder}/${crypto.randomUUID()}.${extension}`;
    const bucket = store.storage.from(EVIDENCE_BUCKET);
    const contentType = extension === "pdf" ? "application/pdf" : `image/${extension === "jpg" ? "jpeg" : extension}`;
    let bytes: ArrayBuffer;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      // Cloud / Drive picks often fail here when the phone never downloaded the file.
      return reply("cloud");
    }
    if (!bytes.byteLength) return reply("cloud");
    const uploaded = await bucket.upload(path, Buffer.from(bytes), { contentType, upsert: false });
    if (uploaded.error) return reply(storageFailureCode(uploaded.error.message));

    let status: string;
    try {
      // Move only a still-requested case to review. Never replace an appeal
      // or a decision that landed while the upload was in progress.
      const { data: moved, error: moveError } = await store.from("profile_verification_cases")
        .update({ status: "in_review", updated_at: new Date().toISOString() })
        .eq("id", item.id)
        .eq("requested_by", me.id)
        .eq("status", "requested")
        .select("status")
        .maybeSingle();
      if (moveError) throw moveError;
      if (moved) {
        status = moved.status;
      } else {
        const { data: current, error: readError } = await readCase();
        if (readError) throw readError;
        if (!current || !isOpenVerification(current.status)) {
          const removed = await bucket.remove([path]);
          return reply(removed.error ? "storage" : "closed");
        }
        status = current.status;
      }
    } catch {
      await bucket.remove([path]);
      return reply("storage");
    }

    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "verification.evidence.upload",
      entityType: "verification_case",
      entityId: item.id,
      metadata: { status },
    });
    revalidatePath("/app/verification");
    revalidatePath("/desk/verification");
    return reply("ok");
  } catch {
    return reply("storage");
  }
}
