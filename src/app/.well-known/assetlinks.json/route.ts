import { buildAssetLinks } from "@/lib/play/asset-links";

/** Required for Play Store Trusted Web Activity (verified app links). */
export async function GET() {
  const body = buildAssetLinks();
  return Response.json(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
