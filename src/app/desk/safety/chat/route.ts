import { requireDesk } from "@/lib/desk/access";
import { isSafetyReportId, type SafetyChatResult } from "@/lib/desk/safety-actions";
import { createServiceClient } from "@/lib/supabase/server";
import { loadSafetyChat } from "../thread-peek";

function reply(result: SafetyChatResult, status = 200) {
  return Response.json(result, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const desk = await requireDesk("/desk/safety");
  const unavailable = { kind: "error", frozen: null } as const;
  if (!desk.allowed) return reply(unavailable, 403);
  const id = new URL(request.url).searchParams.get("report") ?? "";
  if (!isSafetyReportId(id)) return reply(unavailable, 400);

  const db = createServiceClient() ?? desk.supabase;
  const { data: report, error } = await db.from("safety_reports")
    .select("reporter_profile_id, reported_profile_id")
    .eq("id", id)
    .maybeSingle();
  if (error) return reply(unavailable, 503);
  if (!report) return reply(unavailable, 404);
  const chat = await loadSafetyChat(db, report.reporter_profile_id, report.reported_profile_id);
  return reply(chat, chat.kind === "error" ? 503 : 200);
}
