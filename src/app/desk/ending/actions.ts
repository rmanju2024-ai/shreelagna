"use server";

import { requireDesk } from "@/lib/desk/access";
import { refreshDesk } from "@/lib/desk/refresh";
import { renewalBatch, renewalOutcome, type RenewalBatchResult } from "./renewals";

export async function sendRenewAlerts(input: unknown): Promise<RenewalBatchResult> {
  const parsed = renewalBatch.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This reminder request is invalid. Reload the page before trying again." };
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return { ok: false, error: "Only Desk staff can send renewal reminders." };

  const { show, profileIds, requestId } = parsed.data;
  const ids = [...new Set(profileIds.map((id) => id.toLowerCase()))];
  const { data, error } = await desk.supabase.rpc("send_desk_renewal_alerts", {
    p_show: show, p_profile_ids: ids, p_request_id: requestId,
  });
  if (error) {
    return { ok: false, error: "Could not confirm these reminders. You can safely retry here." };
  }

  const results = new Map<string, ReturnType<typeof renewalOutcome.parse>>();
  for (const row of Array.isArray(data) ? data : []) {
    const outcome = renewalOutcome.safeParse(row?.outcome);
    if (typeof row?.profile_id === "string" && outcome.success) results.set(row.profile_id, outcome.data);
  }
  refreshDesk(["/desk/ending", "/desk/audit", "/desk/people"]);
  return {
    ok: true,
    outcomes: ids.map((profileId) => ({ profileId, outcome: results.get(profileId) ?? "unconfirmed" })),
  };
}
