import { cache } from "react";
import { resolveMembership, type Membership, type PaidRow } from "@/lib/membership/access";
import { SALE_PLANS, mapPlanRow, type PlanCard, type PlanRow } from "@/lib/membership/catalog";
import {
  interestLimitFor,
  newFamiliesOnDay,
  quotaWindowStart,
  resolveQuota,
  usedUniqueProfilesSince,
  withBonusSlots,
  type InterestQuota,
} from "@/lib/membership/quota";
import { workingProfileId } from "@/lib/profile/working-profile";
import { istDayStart } from "@/lib/time/ist";

type QueryResult = { data: unknown[] | null; error?: unknown };
type Query = {
  eq: (col: string, value: string) => Query;
  not: (col: string, operator: string, value: null) => Query;
  gte: (col: string, value: string) => Query & PromiseLike<QueryResult>;
  in: (col: string, value: string[]) => Query & PromiseLike<QueryResult>;
  order: (col: string, opts: { ascending: boolean }) => Query & PromiseLike<QueryResult>;
  limit: (n: number) => Query;
  maybeSingle: () => PromiseLike<{ data: unknown; error?: unknown }>;
};

type Db = {
  from: (table: string) => {
    select: (cols: string) => Query & PromiseLike<{ data: unknown[] | null; error?: unknown }>;
  };
};

function asDb(db: unknown): Db {
  return db as Db;
}

async function membershipRow(
  db: unknown,
  userId: string,
  status: "active" | "pending",
  profileId?: string | null,
  throwOnError = false,
): Promise<(PaidRow & { profile_id?: string | null }) | null> {
  const orderCol = status === "pending" ? "created_at" : "ends_at";
  if (!profileId) return null;
  try {
    let query = asDb(db)
      .from("memberships")
      .select("plan_code, status, starts_at, ends_at, profile_id")
      .eq("user_id", userId)
      .eq("status", status)
      .eq("profile_id", profileId);
    if (status === "pending") query = query.eq("source", "request");
    const { data, error } = await query.order(orderCol, { ascending: false }).limit(1).maybeSingle();
    if (error && throwOnError) throw error;
    return (data as PaidRow & { profile_id?: string | null }) ?? null;
  } catch (error) {
    if (throwOnError) throw error;
    return null;
  }
}

export async function fetchPaidMembership(
  db: unknown,
  userId: string,
  profileId?: string | null,
): Promise<PaidRow | null> {
  if (!profileId) return null;
  const live = await membershipRow(db, userId, "active", profileId);
  if (live) return live;
  try {
    const query = asDb(db)
      .from("memberships")
      .select("plan_code, status, starts_at, ends_at, profile_id")
      .eq("user_id", userId)
      .eq("status", "cancelled")
      .not("ends_at", "is", null)
      .eq("profile_id", profileId);
    const { data } = await query.order("ends_at", { ascending: false }).limit(1).maybeSingle();
    return (data as PaidRow | null) ?? null;
  } catch {
    return null;
  }
}

export async function fetchPendingPlanCode(
  db: unknown,
  userId: string,
  profileId?: string | null,
  { throwOnError = false } = {},
): Promise<string | null> {
  if (!profileId) return null;
  const row = await membershipRow(db, userId, "pending", profileId, throwOnError);
  return row?.plan_code ?? null;
}

async function fetchPlansUncached(db: unknown): Promise<PlanCard[]> {
  try {
    const { data } = await asDb(db)
      .from("member_plans")
      .select("code, name, tagline, months, price_inr, featured, for_sale, sort_order, perks, interest_limit");
    const rows = ((data ?? []) as PlanRow[])
      .map((row) => mapPlanRow(row))
      .filter((row): row is PlanCard => Boolean(row));
    const byCode = new Map(rows.map((plan) => [plan.code, plan]));
    for (const plan of SALE_PLANS) {
      if (!byCode.has(plan.code)) byCode.set(plan.code, plan);
    }
    return [...byCode.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  } catch {
    return SALE_PLANS;
  }
}

/** One plans catalogue read per request for Account, Plans, and quota helpers. */
export const fetchPlans = cache(fetchPlansUncached);

/** Prefer a single-plan read — Account hub should not wait on the full catalogue. */
export async function fetchPlanByCode(db: unknown, code: string): Promise<PlanCard | null> {
  const sale = SALE_PLANS.find((plan) => plan.code === code) ?? null;
  try {
    const { data } = await asDb(db)
      .from("member_plans")
      .select("code, name, tagline, months, price_inr, featured, for_sale, sort_order, perks, interest_limit")
      .eq("code", code)
      .maybeSingle();
    const mapped = data ? mapPlanRow(data as PlanRow) : null;
    return mapped ?? sale;
  } catch {
    return sale;
  }
}

export async function loadInterestQuota(
  db: unknown,
  me: { id: string; role?: string | null; welcome_started_at?: string | null; welcome_days?: number | null },
  access: Membership,
  profileIds: string[],
  knownPlans?: PlanCard[],
): Promise<InterestQuota> {
  if (!access.live) return resolveQuota(0, 0);
  const known = access.planCode ? knownPlans?.find((plan) => plan.code === access.planCode) : null;
  const [plan, bonus, paid, bornAt] = await Promise.all([
    known || !access.planCode || access.planCode === "welcome" ? Promise.resolve(known ?? null) : fetchPlanByCode(db, access.planCode),
    readInterestBonus(db, me.id),
    access.kind === "paid" && profileIds[0] ? fetchPaidMembership(db, me.id, profileIds[0]) : Promise.resolve(null),
    access.kind === "welcome" && profileIds[0]
      ? asDb(db).from("profiles").select("created_at").eq("id", profileIds[0]).maybeSingle().then(
          (row) => (row.data as { created_at?: string | null } | null)?.created_at ?? null,
          () => null,
        )
      : Promise.resolve(null),
  ]);
  const limit = withBonusSlots(interestLimitFor(access.kind, plan?.interestLimit), bonus);
  if (!profileIds.length) return resolveQuota(limit, 0);
  const since = quotaWindowStart(access.kind, {
    welcomeStartedAt: bornAt || me.welcome_started_at,
    paidStartsAt: paid?.starts_at,
  });
  try {
    const sinceIso = since ? since.toISOString() : null;
    const interestQuery = asDb(db)
      .from("interests")
      .select("from_profile_id, to_profile_id, created_at")
      .in("from_profile_id", profileIds);
    const viewQuery = asDb(db)
      .from("contact_views")
      .select("viewer_profile_id, viewed_profile_id, created_at")
      .in("viewer_profile_id", profileIds);
    const [interests, views] = await Promise.all([
      sinceIso ? interestQuery.gte("created_at", sinceIso) : interestQuery,
      sinceIso ? viewQuery.gte("created_at", sinceIso) : viewQuery,
    ]);
    if (interests.error || views.error) return resolveQuota(limit, limit ?? 0);
    const interestRows = (interests.data ?? []) as {
      from_profile_id?: string | null;
      to_profile_id?: string | null;
      created_at?: string | null;
    }[];
    const viewRows = (views.data ?? []) as {
      viewer_profile_id?: string | null;
      viewed_profile_id?: string | null;
      created_at?: string | null;
    }[];
    const touchedIds = usedUniqueProfilesSince(interestRows, viewRows, profileIds, since);
    const dailyIds = newFamiliesOnDay(interestRows, viewRows, profileIds, istDayStart(), since);
    return resolveQuota(limit, touchedIds.length, touchedIds, dailyIds.length, access.kind === "house");
  } catch {
    return resolveQuota(limit, limit ?? 0);
  }
}

async function readInterestBonus(db: unknown, userId: string): Promise<number> {
  try {
    const { data } = await asDb(db).from("app_users").select("interest_bonus").eq("id", userId).maybeSingle();
    const n = Number((data as { interest_bonus?: number | null } | null)?.interest_bonus);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  } catch {
    return 0;
  }
}

export type MembershipMe = {
  id: string;
  role?: string | null;
  welcome_started_at?: string | null;
  welcome_days?: number | null;
  active_profile_id?: string | null;
};

export async function loadMembership(
  db: unknown,
  me: MembershipMe,
  profile?: { id?: string | null; created_at?: string | null } | null,
): Promise<Membership> {
  const profileId = profile?.id ?? null;
  if (me.role !== "admin" && me.role !== "service" && !profileId) {
    return NO_PLAN;
  }
  const house = me.role === "admin" || me.role === "service";
  const [paid, startedAt] = await Promise.all([
    house ? null : fetchPaidMembership(db, me.id, profileId),
    !house && profileId && profile?.created_at === undefined
      ? asDb(db).from("profiles").select("created_at").eq("id", profileId).eq("created_by", me.id).maybeSingle().then(
          ({ data }) => (data as { created_at?: string | null } | null)?.created_at ?? null,
          () => null,
        )
      : profile?.created_at ?? null,
  ]);
  const named = paid?.plan_code ? await fetchPlanByCode(db, paid.plan_code) : null;
  return resolveMembership({
    role: me.role,
    welcomeStartedAt: startedAt,
    welcomeDays: me.welcome_days,
    paid,
    planName: named?.name,
  });
}

export async function loadWorkingMembership(
  db: unknown,
  me: MembershipMe,
): Promise<{ access: Membership; profileId: string | null; createdAt: string | null }> {
  try {
    const { data } = await asDb(db)
      .from("profiles")
      .select("id, created_at")
      .eq("created_by", me.id)
      .order("created_at", { ascending: true });
    const listed = (data ?? []) as { id: string; created_at?: string | null }[];
    const profileId = workingProfileId(me.active_profile_id, listed.map((row) => row.id));
    const row = listed.find((item) => item.id === profileId) ?? (listed.length === 1 ? listed[0] : null);
    const access = await loadMembership(db, me, row);
    return { access, profileId: row?.id ?? null, createdAt: row?.created_at ?? null };
  } catch {
    const access = await loadMembership(db, me);
    return { access, profileId: me.active_profile_id ?? null, createdAt: me.welcome_started_at ?? null };
  }
}

const NO_PLAN: Membership = {
  kind: "none",
  live: false,
  lapsed: false,
  label: "Plan needed",
  until: null,
  daysLeft: 0,
  planCode: null,
};

export async function loadMembershipForProfile(db: unknown, profileId: string): Promise<Membership> {
  try {
    const { data: profile } = await asDb(db)
      .from("profiles")
      .select("created_by, created_at")
      .eq("id", profileId)
      .maybeSingle();
    const ownerId = String((profile as { created_by?: string | null } | null)?.created_by ?? "");
    if (!ownerId) return NO_PLAN;
    const { data: owner } = await asDb(db)
      .from("app_users")
      .select("id, role, welcome_started_at, welcome_days")
      .eq("id", ownerId)
      .maybeSingle();
    if (!owner) return NO_PLAN;
    return loadMembership(db, owner as MembershipMe, {
      id: profileId,
      created_at: (profile as { created_at?: string | null }).created_at,
    });
  } catch {
    return NO_PLAN;
  }
}
