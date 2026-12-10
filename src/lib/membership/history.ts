import { isAddonPlan, planByCode, type PlanCard } from "@/lib/membership/catalog";
import { formatIstDate } from "@/lib/time/ist";

export type MembershipHistoryRaw = {
  id: string;
  plan_code: string;
  source: string;
  status: string;
  created_at: string;
  starts_at: string | null;
  ends_at: string | null;
  note: string | null;
};

export type MembershipHistoryItem = {
  id: string;
  planCode: string;
  planName: string;
  outcome: string;
  detail: string;
  when: string;
};

type Db = {
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, value: string) => unknown;
    };
  };
};

export function membershipHistoryCopy(
  row: MembershipHistoryRaw,
  plans: PlanCard[] = [],
  now = Date.now(),
): Omit<MembershipHistoryItem, "id" | "when"> {
  const plan = planByCode(row.plan_code, plans);
  const planName = plan?.name ?? row.plan_code;
  const ended = Boolean(row.ends_at && new Date(row.ends_at).getTime() < now);
  const refunded = Boolean(row.note?.toLowerCase().startsWith("refunded"));
  const addonApplied = isAddonPlan(row.plan_code) || row.note === "Five more applied";

  if (row.status === "pending") {
    return {
      planCode: row.plan_code,
      planName,
      outcome: "Waiting",
      detail: "Requested — our team will contact you.",
    };
  }
  if (row.status === "active" && !ended) {
    return {
      planCode: row.plan_code,
      planName,
      outcome: "Live",
      detail: row.ends_at ? `Active until ${formatIstDate(new Date(row.ends_at))}.` : "Active cover.",
    };
  }
  if (row.status === "active" && ended) {
    return {
      planCode: row.plan_code,
      planName,
      outcome: "Ended",
      detail: row.ends_at ? `Ended on ${formatIstDate(new Date(row.ends_at))}.` : "Cover ended.",
    };
  }
  if (row.status === "cancelled") {
    if (addonApplied) {
      return {
        planCode: row.plan_code,
        planName,
        outcome: "Add-on applied",
        detail: "Five more profiles were added.",
      };
    }
    if (refunded) {
      return {
        planCode: row.plan_code,
        planName,
        outcome: "Cancelled",
        detail: "Cover closed after a refund note.",
      };
    }
    if (!row.starts_at && row.source === "request") {
      return {
        planCode: row.plan_code,
        planName,
        outcome: "Not approved",
        detail: "This request was closed without activating a cover.",
      };
    }
    return {
      planCode: row.plan_code,
      planName,
      outcome: "Closed",
      detail: row.ends_at
        ? `Ended on ${formatIstDate(new Date(row.ends_at))}.`
        : row.source === "grant"
          ? "Staff grant closed."
          : "Cover closed.",
    };
  }
  return {
    planCode: row.plan_code,
    planName,
    outcome: row.status.replace(/_/g, " "),
    detail: row.source === "grant" ? "Staff grant." : "Member request.",
  };
}

export async function fetchMembershipHistory(
  db: unknown,
  userId: string,
  profileId: string | null | undefined,
  plans: PlanCard[] = [],
  limit = 12,
): Promise<MembershipHistoryItem[]> {
  if (!profileId) return [];
  try {
    const query = (db as Db)
      .from("memberships")
      .select("id, plan_code, source, status, created_at, starts_at, ends_at, note")
      .eq("user_id", userId) as {
      eq: (col: string, value: string) => {
        order: (col: string, opts: { ascending: boolean }) => {
          limit: (n: number) => PromiseLike<{ data: MembershipHistoryRaw[] | null; error?: unknown }>;
        };
      };
    };
    const { data, error } = await query.eq("profile_id", profileId).order("created_at", { ascending: false }).limit(limit);
    if (error || !data?.length) return [];
    return data.map((row) => {
      const copy = membershipHistoryCopy(row, plans);
      return {
        id: row.id,
        when: row.created_at,
        ...copy,
      };
    });
  } catch {
    return [];
  }
}
