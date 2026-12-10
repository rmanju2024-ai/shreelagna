"use server";

import { requireDesk } from "@/lib/desk/access";
import { writeAudit } from "@/lib/desk/audit";
import {
  isMissingSafetyColumn,
  isMissingSafetyNotes,
  isSafetyReportId,
  orderedProfilePair,
  parseSafetyEnforce,
  type SafetySaveResult,
  type SafetySaveStep,
} from "@/lib/desk/safety-actions";
import { notifySafetyEnforceOutcomes } from "@/lib/safety/outcome-notify";
import { createServiceClient } from "@/lib/supabase/server";
import { refreshDesk } from "@/lib/desk/refresh";

const STATUSES = ["new", "in_review", "resolved", "dismissed"];

export async function updateSafetyCase(formData: FormData): Promise<SafetySaveResult> {
  const desk = await requireDesk("/desk/safety");
  if (!desk.allowed) return { kind: "error" };
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const expected = String(formData.get("expected_status") ?? "");
  const staffNote = String(formData.get("staff_note") ?? "").trim().slice(0, 2000);
  if (!isSafetyReportId(id) || !STATUSES.includes(status) || !formData.has("expected_status")
    || (expected && !STATUSES.includes(expected))) return { kind: "error" };
  const db = createServiceClient() ?? desk.supabase;
  const assigneeId = desk.me?.id ?? null;
  if (!assigneeId) return { kind: "error" };
  const { data: owned, error: ownedError } = await db.from("safety_reports")
    .select("assigned_to").eq("id", id).maybeSingle();
  if (ownedError || !owned) return { kind: "error" };
  if (!owned.assigned_to) return { kind: "unassigned" };
  if (owned.assigned_to !== assigneeId) return { kind: "held" };
  const patch: {
    status: string;
    staff_note?: string;
    reviewed_by: string | null;
    reviewed_at?: string;
  } = {
    status,
    reviewed_by: assigneeId,
  };
  if (staffNote) {
    patch.staff_note = staffNote;
    patch.reviewed_at = new Date().toISOString();
  } else if (status === "resolved" || status === "dismissed") {
    patch.reviewed_at = new Date().toISOString();
  }
  // Keep the assignee predicate on the write so a mid-flight reassign cannot slip through.
  const update = db.from("safety_reports").update(patch).eq("id", id).eq("assigned_to", assigneeId);
  const { data: report, error } = await (expected ? update.eq("status", expected) : update.is("status", null))
    .select("reporter_profile_id, reported_profile_id").maybeSingle();
  if (error) return { kind: "error" };
  if (!report) return { kind: "stale" };

  const enforce = parseSafetyEnforce({
    hide: formData.get("hide_profile"),
    block: formData.get("block_both"),
    freeze: formData.get("freeze_chat"),
  });
  const reported = report.reported_profile_id;
  const reporter = report.reporter_profile_id;
  const changes: Partial<typeof enforce> = {};
  const updates: [SafetySaveStep, () => Promise<boolean>][] = [];
  if (staffNote) updates.push(["note", async () => {
    const saved = await db.from("safety_notes").insert({ report_id: id, body: staffNote, created_by: desk.me?.id ?? null });
    // Older databases keep a single note on the report itself.
    return !saved.error || isMissingSafetyNotes(saved.error);
  }]);
  // An omitted control is unchanged, not an instruction to lift enforcement.
  if (formData.has("hide_profile")) {
    changes.hide = enforce.hide;
    updates.push(["hide", async () => {
      if (!reported) return false;
      const query = db.from("profiles").update({ status: enforce.hide ? "hidden" : "active" }).eq("id", reported);
      const result = await (enforce.hide ? query.neq("status", "banned") : query.eq("status", "hidden"));
      return !result.error;
    }]);
  }
  if (formData.has("block_both")) {
    changes.block = enforce.block;
    updates.push(["block", async () => {
      if (!reporter || !reported) return false;
      const rows = [
        { blocker_profile_id: reporter, blocked_profile_id: reported },
        { blocker_profile_id: reported, blocked_profile_id: reporter },
      ];
      const conflict = { onConflict: "blocker_profile_id,blocked_profile_id" };
      if (enforce.block) {
        const marked = await db.from("member_blocks").upsert(rows.map((row) => ({ ...row, by_staff: true })), conflict);
        if (!isMissingSafetyColumn(marked.error, "by_staff")) return !marked.error;
        const legacy = await db.from("member_blocks").upsert(rows, { ...conflict, ignoreDuplicates: true });
        return !legacy.error;
      }
      const pair = rows.map((row) => `and(blocker_profile_id.eq.${row.blocker_profile_id},blocked_profile_id.eq.${row.blocked_profile_id})`).join(",");
      const remove = () => db.from("member_blocks").delete().or(pair);
      const lifted = await remove().eq("by_staff", true);
      if (!isMissingSafetyColumn(lifted.error, "by_staff")) return !lifted.error;
      const legacy = await remove();
      return !legacy.error;
    }]);
  }
  if (formData.has("freeze_chat")) {
    changes.freeze = enforce.freeze;
    updates.push(["freeze", async () => {
      if (!reporter || !reported) return false;
      const [a, b] = orderedProfilePair(reporter, reported);
      const result = enforce.freeze
        ? await db.from("threads").upsert({ profile_a: a, profile_b: b, frozen: true }, { onConflict: "profile_a,profile_b" })
        : await db.from("threads").update({ frozen: false }).eq("profile_a", a).eq("profile_b", b);
      return !result.error;
    }]);
  }
  const results = await Promise.allSettled(updates.map(([, run]) => run()));
  const failed = updates.flatMap(([step], i) => {
    const result = results[i];
    return result.status === "fulfilled" && result.value ? [] : [step];
  });
  await writeAudit({
    actorUserId: desk.me?.id,
    actorRole: desk.me?.role,
    action: "safety.case.review",
    entityType: "safety_report",
    entityId: id,
    metadata: { status, ...changes, ...(failed.length ? { failed } : {}), ...(reported ? { profile: reported } : {}) },
  });
  if (reported && typeof changes.hide === "boolean" && !failed.includes("hide")) {
    await writeAudit({
      actorUserId: desk.me?.id,
      actorRole: desk.me?.role,
      action: "profile.status",
      entityType: "profile",
      entityId: reported,
      metadata: {
        by: "staff",
        status: changes.hide ? "hidden" : "active",
        from: changes.hide ? "active" : "hidden",
        via: "safety",
        report: id,
      },
    });
  }
  if (Object.keys(changes).length) {
    await notifySafetyEnforceOutcomes(db, {
      reporterProfileId: reporter,
      reportedProfileId: reported,
      changes,
      failed,
    }).catch(() => undefined);
  }
  refreshDesk([
    "/desk/safety",
    "/desk/analytics",
    "/desk/profiles",
    "/desk/people",
    "/desk/audit",
    "/app/chat",
    "/app/alerts",
    "/app/safety",
  ]);
  return failed.length ? { kind: "partial", failed } : { kind: "saved" };
}
