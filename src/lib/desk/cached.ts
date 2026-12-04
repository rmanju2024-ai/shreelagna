import { unstable_cache } from "next/cache";
import { fetchDeskTickets } from "@/lib/desk/ticket-rows";
import { fetchPulseMedia, fetchPulseProfiles, fetchWeekPresence } from "@/lib/desk/pulse-profiles";
import { EMPTY_DESK_PULSE } from "@/lib/desk/stats";
import { WELCOME_DAYS, WELCOME_PLAN_NAME } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDate, formatIstMonth, istDayKey, istMonthKey, istWeekStartKey } from "@/lib/time/ist";

function serviceDb() {
  const db = createServiceClient();
  if (!db) throw new Error("no-service");
  return db;
}

export const cachedDeskTickets = (from: number, to: number, status = "", oldest = false) =>
  unstable_cache(
    async () => fetchDeskTickets(serviceDb(), from, to, status, oldest),
    ["desk-tickets", String(from), String(to), status, oldest ? "oldest" : "newest"],
    { revalidate: 20, tags: ["desk"] },
  )();

export const cachedAuditPage = (from: number, to: number) =>
  unstable_cache(
    async () => {
      const db = serviceDb();
      const [{ data, error }, counted] = await Promise.all([
        db
          .from("audit_events")
          .select("id, at, actor_user_id, actor_role, action, entity_type, entity_id, metadata")
          .in("actor_role", ["service", "admin"])
          .neq("entity_type", "ticket")
          .order("at", { ascending: false })
          .range(from, to),
        db
          .from("audit_events")
          .select("id", { count: "exact", head: true })
          .in("actor_role", ["service", "admin"])
          .neq("entity_type", "ticket"),
      ]);
      const rows = error ? [] : (data ?? []);
      const actorIds = [
        ...new Set(rows.map((row) => row.actor_user_id).filter((id): id is string => Boolean(id))),
      ];
      const actors = actorIds.length
        ? await db.from("app_users").select("id, display_name, email, role").in("id", actorIds)
        : { data: [] };
      return {
        rows,
        total: counted.count ?? rows.length,
        actors: actors.data ?? [],
      };
    },
    ["desk-audit-no-tickets", String(from), String(to)],
    { revalidate: 20, tags: ["desk"] },
  )();

export const cachedStaffRoster = () =>
  unstable_cache(
    async () => {
      const { data } = await serviceDb()
        .from("app_users")
        .select("id, email, display_name, role")
        .in("role", ["service", "admin"])
        .order("display_name");
      return data ?? [];
    },
    ["desk-staff"],
    { revalidate: 30, tags: ["desk"] },
  )();

export const cachedPulseProfiles = () =>
  unstable_cache(
    async () => fetchPulseProfiles(serviceDb()),
    ["desk-pulse-profiles-v2"],
    { revalidate: 30, tags: ["desk"] },
  )();

export const cachedPulseMedia = () =>
  unstable_cache(
    async () => fetchPulseMedia(serviceDb()),
    ["desk-pulse-media"],
    { revalidate: 30, tags: ["desk"] },
  )();

export const cachedWeekPresence = () =>
  unstable_cache(
    async () => {
      const now = new Date();
      return fetchWeekPresence(serviceDb(), istWeekStartKey(now), istDayKey(now));
    },
    ["desk-week-presence"],
    { revalidate: 30, tags: ["desk"] },
  )();

async function headCount(query: PromiseLike<{ count: number | null }>) {
  const { count } = await query;
  return count ?? 0;
}

export const cachedDeskPulse = () =>
  unstable_cache(
    async () => {
      const db = serviceDb();
      const now = new Date();
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const todayStart = new Date(`${istDayKey(now)}T00:00:00+05:30`).toISOString();
      const welcomeSince = new Date(now.getTime() - WELCOME_DAYS * 24 * 60 * 60 * 1000).toISOString();
      const profiles = () => db.from("profiles").select("id", { count: "exact", head: true });
      const tickets = () => db.from("tickets").select("id", { count: "exact", head: true });
      const interests = () => db.from("interests").select("id", { count: "exact", head: true });
      const [year, month] = istMonthKey(now).split("-").map(Number);
      const months = Array.from({ length: 12 }, (_, index) => {
        const ago = 11 - index;
        const start = new Date(Date.UTC(year, month - 1 - ago, 1));
        const end = new Date(Date.UTC(year, month - ago, 1));
        return { label: formatIstMonth(start), start: start.toISOString(), end: end.toISOString() };
      });

      const catalog = await fetchPlans(db);
      const [
        members,
        seenMembers,
        profileTotal,
        vadhu,
        vara,
        active,
        hidden,
        onHold,
        draft,
        inReview,
        ticketsNew,
        ticketsBusy,
        ticketsHold,
        ticketsDone,
        interestsPending,
        interestsAccepted,
        viewsWeek,
        welcomeWindow,
        createdToday,
        createdWeek,
        createdMonth,
        createdMonths,
        purchasedMonths,
        paidByPlan,
      ] = await Promise.all([
        headCount(db.from("app_users").select("id", { count: "exact", head: true }).eq("role", "member")),
        headCount(
          db.from("app_users").select("id", { count: "exact", head: true }).eq("role", "member").not("last_seen_at", "is", null),
        ),
        headCount(profiles()),
        headCount(profiles().eq("profile_type", "vadhu")),
        headCount(profiles().eq("profile_type", "vara")),
        headCount(profiles().eq("status", "active")),
        headCount(profiles().eq("status", "hidden")),
        headCount(profiles().eq("status", "on_hold")),
        headCount(profiles().eq("status", "draft")),
        headCount(profiles().eq("status", "pending_review")),
        headCount(tickets().or("status.eq.new,status.is.null")),
        headCount(tickets().eq("status", "in_progress")),
        headCount(tickets().eq("status", "on_hold")),
        headCount(tickets().eq("status", "done")),
        headCount(interests().eq("status", "pending")),
        headCount(interests().eq("status", "accepted")),
        headCount(db.from("profile_views").select("id", { count: "exact", head: true }).gte("viewed_at", weekAgo)),
        headCount(
          db.from("app_users").select("id", { count: "exact", head: true }).eq("role", "member").gte("welcome_started_at", welcomeSince),
        ),
        headCount(profiles().gte("created_at", todayStart)),
        headCount(profiles().gte("created_at", weekAgo)),
        headCount(profiles().gte("created_at", monthAgo)),
        Promise.all(months.map((item) => headCount(profiles().gte("created_at", item.start).lt("created_at", item.end)))),
        Promise.all(
          months.map((item) =>
            headCount(
              db
                .from("memberships")
                .select("id", { count: "exact", head: true })
                .in("status", ["active", "cancelled"])
                .gte("created_at", item.start)
                .lt("created_at", item.end),
            ),
          ),
        ),
        Promise.all(
          catalog.map((plan) =>
            headCount(
              db
                .from("memberships")
                .select("id", { count: "exact", head: true })
                .eq("status", "active")
                .eq("plan_code", plan.code)
                .gt("ends_at", now.toISOString()),
            ),
          ),
        ),
      ]);

      const paidMembers = paidByPlan.reduce((sum, count) => sum + count, 0);
      const welcome = Math.max(0, welcomeWindow);
      const noPlan = Math.max(0, members - paidMembers - welcome);
      const pulse = {
        ...EMPTY_DESK_PULSE,
        members,
        profiles: profileTotal,
        vadhu,
        vara,
        active,
        hidden,
        onHold,
        draft,
        inReview,
        signedInNoProfile: seenMembers,
        ticketsNew,
        ticketsBusy,
        ticketsHold,
        ticketsDone,
        interestsPending,
        interestsAccepted,
        viewsWeek,
      };
      const created = {
        today: createdToday,
        lastWeek: createdWeek,
        lastMonth: createdMonth,
        daily: [{ label: formatIstDate(now, false), count: createdToday }],
        monthly: months.map((item, index) => ({ label: item.label, count: createdMonths[index] ?? 0 })),
      };
      const purchased = {
        today: 0,
        lastWeek: 0,
        lastMonth: 0,
        daily: [],
        monthly: months.map((item, index) => ({ label: item.label, count: purchasedMonths[index] ?? 0 })),
      };
      const usage = {
        paidMembers,
        welcome,
        noPlan,
        rows: [
          ...catalog.map((plan, index) => ({ label: plan.name, count: paidByPlan[index] ?? 0 })),
          { label: WELCOME_PLAN_NAME, count: welcome },
          { label: "No plan", count: noPlan },
        ],
      };
      return { pulse, created, purchased, usage };
    },
    ["desk-pulse-counts"],
    { revalidate: 20, tags: ["desk"] },
  )();
