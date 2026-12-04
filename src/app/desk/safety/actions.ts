"use server";

import { requireDesk } from "@/lib/desk/access";
import { isMissingColumnError } from "@/lib/profile/db-errors";
import { writeAudit } from "@/lib/desk/audit";
import { orderedProfilePair, parseSafetyEnforce } from "@/lib/desk/safety-actions";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";

export async function updateSafetyCase(formData: FormData) {
  const desk = await requireDesk("/desk/safety");
  if (!desk.allowed) return;
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const staffNote = String(formData.get("staff_note") ?? "").trim().slice(0, 2000);
  if (!id || !["new", "in_review", "resolved", "dismissed"].includes(status)) return;
  const db = createServiceClient() ?? desk.supabase;
  const { data: report } = await db
    .from("safety_reports")
    .select("id, reporter_profile_id, reported_profile_id")
    .eq("id", id)
    .maybeSingle();
  const patch: {
    status: string;
    staff_note?: string;
    reviewed_by: string | null;
    reviewed_at?: string;
  } = {
    status,
    reviewed_by: desk.me?.id ?? null,
  };
  if (staffNote) {
    patch.staff_note = staffNote;
    patch.reviewed_at = new Date().toISOString();
  } else if (status === "resolved" || status === "dismissed") {
    patch.reviewed_at = new Date().toISOString();
  }
  const { error } = await db.from("safety_reports").update(patch).eq("id", id);
  const enforce = parseSafetyEnforce({
    hide: formData.get("hide_profile"),
    block: formData.get("block_both"),
    freeze: formData.get("freeze_chat"),
  });
  if (!error && staffNote) {
    await db.from("safety_notes").insert({
      report_id: id,
      body: staffNote,
      created_by: desk.me?.id ?? null,
    });
  }
  if (!error && report) {
    const reported = String(report.reported_profile_id);
    const reporter = String(report.reporter_profile_id);
    if (reported) {
      if (enforce.hide) {
        await db.from("profiles").update({ status: "hidden" }).eq("id", reported).neq("status", "banned");
      } else {
        await db.from("profiles").update({ status: "active" }).eq("id", reported).eq("status", "hidden");
      }
    }
    if (reported && reporter) {
      if (enforce.block) {
        const marked = await db.from("member_blocks").upsert(
          [
            { blocker_profile_id: reporter, blocked_profile_id: reported, by_staff: true },
            { blocker_profile_id: reported, blocked_profile_id: reporter, by_staff: true },
          ],
          { onConflict: "blocker_profile_id,blocked_profile_id" },
        );
        if (marked.error && isMissingColumnError(marked.error, "by_staff")) {
          await db.from("member_blocks").upsert(
            [
              { blocker_profile_id: reporter, blocked_profile_id: reported },
              { blocker_profile_id: reported, blocked_profile_id: reporter },
            ],
            { onConflict: "blocker_profile_id,blocked_profile_id", ignoreDuplicates: true },
          );
        }
      } else {
        const lifted = await db.from("member_blocks").delete().eq("blocker_profile_id", reporter).eq("blocked_profile_id", reported).eq("by_staff", true);
        await db.from("member_blocks").delete().eq("blocker_profile_id", reported).eq("blocked_profile_id", reporter).eq("by_staff", true);
        if (lifted.error && isMissingColumnError(lifted.error, "by_staff")) {
          await db.from("member_blocks").delete().eq("blocker_profile_id", reporter).eq("blocked_profile_id", reported);
          await db.from("member_blocks").delete().eq("blocker_profile_id", reported).eq("blocked_profile_id", reporter);
        }
      }
    }
    if (reported && reporter) {
      const [a, b] = orderedProfilePair(reporter, reported);
      if (enforce.freeze) {
        await db.from("threads").upsert(
          { profile_a: a, profile_b: b, frozen: true },
          { onConflict: "profile_a,profile_b" },
        );
      } else {
        await db.from("threads").update({ frozen: false }).eq("profile_a", a).eq("profile_b", b);
      }
    }
  }
  if (!error) {
    await writeAudit({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      action: "safety.case.review",
      entityType: "safety_report",
      entityId: id,
      metadata: { status, ...enforce },
    });
    refreshDesk(["/desk/safety", "/desk/analytics", "/desk/profiles", "/app/chat"]);
  }
}
