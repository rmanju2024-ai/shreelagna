import { isAddonPlan } from "@/lib/membership/catalog";
import { recordAndDeliverNotice } from "@/lib/notify/house-notice";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDate } from "@/lib/time/ist";

type MembershipOp = "confirm" | "decline" | "extend" | "refund" | "grant";

export function membershipNoticeCopy(input: {
  operation: MembershipOp;
  planCode: string;
  planName: string;
  endsAt?: string | Date | null;
  months?: number | null;
}): { kind: string; title: string; body: string } | null {
  const name = input.planName.trim() || input.planCode;
  const until = input.endsAt
    ? formatIstDate(input.endsAt instanceof Date ? input.endsAt : new Date(input.endsAt))
    : null;
  switch (input.operation) {
    case "confirm":
      if (isAddonPlan(input.planCode)) {
        return {
          kind: "plan_addon",
          title: "Add-on applied",
          body: "Five more profiles were added to your account.",
        };
      }
      return {
        kind: "plan_approved",
        title: "Plan approved",
        body: until ? `${name} is active until ${until}.` : `${name} is now active.`,
      };
    case "decline":
      return {
        kind: "plan_rejected",
        title: "Plan request closed",
        body: `Your ${name} request was not approved. You can request again from Plans.`,
      };
    case "extend":
      return {
        kind: "plan_extended",
        title: "Plan extended",
        body: until
          ? `${name} now runs until ${until}.`
          : input.months
            ? `${name} was extended by ${input.months} month${input.months === 1 ? "" : "s"}.`
            : `${name} was extended.`,
      };
    case "refund":
      return {
        kind: "plan_refunded",
        title: "Plan cancelled",
        body: `Your ${name} cover was cancelled. Open Plans for your membership history.`,
      };
    case "grant":
      if (isAddonPlan(input.planCode)) {
        return {
          kind: "plan_addon",
          title: "Add-on applied",
          body: "Five more profiles were added to your account.",
        };
      }
      return {
        kind: "plan_granted",
        title: "Plan activated",
        body: until ? `${name} is active until ${until}.` : `${name} is now active.`,
      };
    default:
      return null;
  }
}

/** In-app Alerts + push/WhatsApp for membership desk decisions. Best effort. */
export async function notifyMembershipOutcome(input: {
  userId: string;
  profileId?: string | null;
  operation: MembershipOp;
  planCode: string;
  planName: string;
  endsAt?: string | Date | null;
  months?: number | null;
}): Promise<void> {
  const copy = membershipNoticeCopy(input);
  if (!copy) return;
  const db = createServiceClient();
  if (!db) return;
  await recordAndDeliverNotice(db, {
    userId: input.userId,
    kind: copy.kind,
    title: copy.title,
    body: copy.body,
    href: "/app/plans",
    forProfileId: input.profileId ?? null,
  });
}
