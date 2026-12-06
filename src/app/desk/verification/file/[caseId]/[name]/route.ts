import { requireDesk } from "@/lib/desk/access";
import { createServiceClient } from "@/lib/supabase/server";
import { EVIDENCE_BUCKET, evidenceFolder } from "@/lib/verification/evidence";
import { isOpenVerification } from "@/lib/verification/member-cases";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
  heic: "image/heic",
  heif: "image/heif",
};

export async function GET(_request: Request, context: { params: Promise<{ caseId: string; name: string }> }) {
  const { caseId, name: fileName } = await context.params;
  if (!/^[A-Za-z0-9._-]+$/.test(fileName) || fileName === "." || fileName === "..") {
    return new Response("Not found", { status: 404 });
  }
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return new Response("Not found", { status: 404 });
  const store = createServiceClient();
  if (!store) return new Response("Not found", { status: 404 });
  const { data: item } = await store
    .from("profile_verification_cases")
    .select("id, profile_id, status, assigned_to")
    .eq("id", caseId)
    .maybeSingle();
  if (!item || !isOpenVerification(item.status)) return new Response("Not found", { status: 404 });
  if (!desk.admin && item.assigned_to !== desk.me.id) {
    return new Response("Not found", { status: 404 });
  }
  const path = `${evidenceFolder(item.profile_id, item.id)}/${fileName}`;
  const downloaded = await store.storage.from(EVIDENCE_BUCKET).download(path);
  if (downloaded.error || !downloaded.data) return new Response("Not found", { status: 404 });
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return new Response(downloaded.data, {
    headers: {
      "Content-Type": TYPES[extension] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="marriage-connect-${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
