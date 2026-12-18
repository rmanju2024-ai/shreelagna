export const runtime = "edge";
export const dynamic = "force-dynamic";

/** Tells an open app which build the server is running, so it can reload after a deploy. */
export function GET() {
  return Response.json(
    { build: process.env.NEXT_PUBLIC_BUILD_ID ?? "" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
