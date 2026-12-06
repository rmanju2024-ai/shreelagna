import { unstable_cache } from "next/cache";
import { fetchAuditPage } from "@/lib/desk/audit-rows";
import { fetchDeskTickets } from "@/lib/desk/ticket-rows";
import { fetchPulseMedia, fetchPulseProfiles, fetchWeekPresence } from "@/lib/desk/pulse-profiles";
import { EMPTY_DESK_PULSE } from "@/lib/desk/stats";
import { WELCOME_DAYS, WELCOME_PLAN_NAME } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstMonth, istDayKey, istMonthKey, istWeekStartKey } from "@/lib/time/ist";

function serviceDb() {
  const db = createServiceClient();
  if (!db) throw new Error("no-service");
  return db;
}

export const cachedDeskTickets = (from: number, to: number, status = "", oldest = false) =>
  unstable_cache(
    async () => fetchDeskTickets(serviceDb(), from, to, status, oldest),
    ["desk-tickets", String(from), String(to), status, oldest ? "oldest" : "newest"],
    { revalidate: 20, tags: ["desk-tickets"] },
  )();

export const cachedAuditPage = (from: number, to: number, kind = "all") =>
  unstable_cache(
    () => fetchAuditPage(serviceDb(), from, to, kind as "all"),
    ["desk-audit-no-tickets-v3", String(from), String(to), kind],
    { revalidate: 20, tags: ["desk-audit"] },
  )();

export const cachedStaffRoster = () =>
  unstable_cache(
    async () => {
      const { data, error } = await serviceDb()
        .from("app_users")
        .select("id, email, display_name, role")
        .in("role", ["service", "admin"])
        .order("display_name");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    ["desk-staff"],
    { revalidate: 30, tags: ["desk-staff"] },
  )();

export const cachedPulseProfiles = () =>
  unstable_cache(
    async () => fetchPulseProfiles(serviceDb()),
    ["desk-pulse-profiles-v2"],
    { revalidate: 30 },
  )();

export const cachedPulseMedia = () =>
  unstable_cache(
    async () => fetchPulseMedia(serviceDb()),
    ["desk-pulse-media"],
    { revalidate: 30 },
  )();

export const cachedWeekPresence = () =>
  unstable_cache(
    async () => {
      const now = new Date();
      return fetchWeekPresence(serviceDb(), istWeekStartKey(now), istDayKey(now));
    },
    ["desk-week-presence"],
    { revalidate: 30 },
  )();

export const cachedDeskPulse = () =>
  unstable_cache(
    async () => {
      const db = serviceDb();
      const now = new Date();
      const [year, month] = istMonthKey(now).split("-").map(Number);
      const months = Array.from({ length: 12 }, (_, index) => {
        const ago = 11 - index;
        const start = new Date(Date.UTC(year, month - 1 - ago, 1));
        return { label: formatIstMonth(start), key: istMonthKey(start) };
      });

      const [catalog, { data, error }] = await Promise.all([
        fetchPlans(db),
        db.rpc("desk_overview_counts", { p_now: now.toISOString(), p_welcome_days: WELCOME_DAYS }),
      ]);
      if (error || !data) throw new Error(error?.message ?? "No desk counts returned");
      type Counts = Record<string, number>;
      const { profiles, members, tickets, interests, viewsWeek, profileMonths, planMonths, livePlans } = data as {
        profiles: Counts; members: Counts; tickets: Counts; interests: Counts; viewsWeek: number;
        profileMonths: Counts; planMonths: Counts; livePlans: Counts;
      };
      const paidByPlan = catalog.map((plan) => livePlans[plan.code] ?? 0);
      const paidMembers = paidByPlan.reduce((sum, count) => sum + count, 0);
      const welcome = members.welcome;
      const noPlan = Math.max(0, members.members - paidMembers - welcome);
      const pulse = {
        ...EMPTY_DESK_PULSE,
        members: members.members,
        profiles: profiles.profiles,
        vadhu: profiles.vadhu,
        vara: profiles.vara,
        active: profiles.active,
        hidden: profiles.hidden,
        onHold: profiles.hold,
        draft: profiles.draft,
        inReview: profiles.review,
        signedInNoProfile: members.seen,
        ticketsNew: tickets.new,
        ticketsBusy: tickets.busy,
        ticketsHold: tickets.hold,
        ticketsDone: tickets.done,
        interestsPending: interests.pending,
        interestsAccepted: interests.accepted,
        viewsWeek,
      };
      const created = {
        today: profiles.today,
        lastWeek: profiles.week,
        lastMonth: profiles.month,
        monthly: months.map((item) => ({ label: item.label, count: profileMonths[item.key] ?? 0 })),
      };
      const purchased = {
        monthly: months.map((item) => ({ label: item.label, count: planMonths[item.key] ?? 0 })),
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
    ["desk-pulse-counts-v2"],
    { revalidate: 30 },
  )();
