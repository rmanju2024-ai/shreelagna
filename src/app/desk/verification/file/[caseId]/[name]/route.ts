import { requireDesk } from "@/lib/desk/access";
import { EVIDENCE_BUCKET, evidenceStore, listEvidencePaths } from "@/lib/verification/evidence";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
  heic: "image/heic",
  heif: "image/heif",
};

export async function GET(_request: Request, context: { params: Promise<{ caseId: string; name: string }> }) {
  const { caseId, name } = await context.params;
  const fileName = decodeURIComponent(name);
  if (!/^[A-Za-z0-9._-]+$/.test(fileName)) return new Response("Not found", { status: 404 });
  const desk = await requireDesk("/desk/verification");
  if (!desk.allowed) return new Response("Not found", { status: 404 });
  const store = await evidenceStore();
  if (!store) return new Response("Not found", { status: 404 });
  const { data: item } = await store
    .from("profile_verification_cases")
    .select("id, profile_id")
    .eq("id", caseId)
    .maybeSingle();
  if (!item) return new Response("Not found", { status: 404 });
  const paths = await listEvidencePaths(store, String(item.profile_id), String(item.id));
  const path = paths.find((itemPath) => itemPath.endsWith(`/${fileName}`));
  if (!path) return new Response("Not found", { status: 404 });
  const downloaded = await store.storage.from(EVIDENCE_BUCKET).download(path);
  if (downloaded.error || !downloaded.data) return new Response("Not found", { status: 404 });
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return new Response(downloaded.data, {
    headers: {
      "Content-Type": TYPES[extension] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="marriage-connect-${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
