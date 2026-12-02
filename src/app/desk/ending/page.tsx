import Link from "next/link";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskPager } from "@/app/desk/desk-pager";
import { SendAllRenewAlerts, SendRenewAlert } from "@/app/desk/ending/send-alert";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, DESK_PAGE_SIZE } from "@/lib/desk/pager";
import { resolveMembership, type PaidRow } from "@/lib/membership/access";
import { WELCOME_DAYS } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDate } from "@/lib/time/ist";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const FILTERS = ["ending", "expired", "both"] as const;
type Filter = (typeof FILTERS)[number];

type Person = { id: string; email: string; display_name: string | null; welcome_days: number | null; role: string | null };
type Profile = {
  id: string;
  created_by: string;
  member_code: string | null;
  subject_full_name: string | null;
  subject_mobile: string | null;
  created_at: string;
};
type Paid = PaidRow & { user_id: string; profile_id?: string | null };

function pickedFilter(raw?: string): Filter {
  return FILTERS.includes(raw as Filter) ? (raw as Filter) : "both";
}

function inWindow(end: number, now: number, until: number, show: Filter) {
  if (show === "ending") return end > now && end <= until;
  if (show === "expired") return end <= now;
  return end <= until;
}

export default async function DeskEndingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; show?: string }>;
}) {
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return null;
  const query = await searchParams;
  const page = deskPage(query.page);
  const show = pickedFilter(query.show);
  const now = new Date();
  const nowMs = now.getTime();
  const untilMs = nowMs + WEEK_MS;
  const db = createServiceClient() ?? desk.supabase;
  const welcomeNewest = new Date(
    (show === "expired" ? nowMs : untilMs) - WELCOME_DAYS * DAY_MS,
  ).toISOString();

  const [catalog, paidResult, profileResult, customDays] = await Promise.all([
    fetchPlans(db),
    db
      .from("memberships")
      .select("user_id, profile_id, plan_code, status, starts_at, ends_at")
      .eq("status", "active")
      .not("ends_at", "is", null)
      .limit(2000),
    db
      .from("profiles")
      .select("id, created_by, member_code, subject_full_name, subject_mobile, created_at")
      .lte("created_at", welcomeNewest)
      .order("created_at", { ascending: false })
      .limit(2000),
    db.from("app_users").select("id").not("welcome_days", "is", null).neq("welcome_days", WELCOME_DAYS).limit(200),
  ]);

  const paidRows = (paidResult.data ?? []) as Paid[];
  const customIds = ((customDays.data ?? []) as { id: string }[]).map((row) => row.id);
  const paidOwnerIds = [...new Set(paidRows.map((row) => row.user_id).filter(Boolean))];
  const extraIds = [...new Set([...customIds, ...paidOwnerIds])];
  const extraProfiles = extraIds.length
    ? (
        (
          await db
            .from("profiles")
            .select("id, created_by, member_code, subject_full_name, subject_mobile, created_at")
            .in("created_by", extraIds)
        ).data ?? []
      )
    : [];
  const profiles = [
    ...new Map(
      [...((profileResult.data ?? []) as Profile[]), ...(extraProfiles as Profile[])].map((row) => [row.id, row]),
    ).values(),
  ];
  const userIds = [...new Set(profiles.map((row) => row.created_by).filter(Boolean))];
  const { data: peopleRows } = userIds.length
    ? await db.from("app_users").select("id, email, display_name, welcome_days, role").in("id", userIds)
    : { data: [] as Person[] };
  const people = new Map(((peopleRows ?? []) as Person[]).map((row) => [row.id, row]));
  const names = new Map(catalog.map((plan) => [plan.code, plan.name]));

  const lines = profiles.flatMap((profile) => {
    const person = people.get(profile.created_by);
    if (!person || person.role === "admin" || person.role === "service") return [];
    const paid =
      paidRows.find((row) => row.profile_id === profile.id) ??
      paidRows.find((row) => row.user_id === profile.created_by && !row.profile_id) ??
      null;
    const cover = resolveMembership({
      role: person.role,
      welcomeStartedAt: profile.created_at,
      welcomeDays: person.welcome_days,
      paid,
      planName: paid?.plan_code ? names.get(paid.plan_code) ?? null : null,
      now,
    });
    if (!cover.until || (cover.kind !== "welcome" && cover.kind !== "paid" && !cover.lapsed)) return [];
    const end = cover.until.getTime();
    if (!inWindow(end, nowMs, untilMs, show)) return [];
    if (cover.kind === "none" && !cover.lapsed) return [];
    const past = end <= nowMs;
    const days = Math.ceil((end - nowMs) / DAY_MS);
    const when = past ? (days === 0 ? "Ended today" : `Ended ${formatIstDate(cover.until)}`) : days <= 1 ? "Ends tomorrow" : `Ends in ${days} days`;
    const label = cover.label.replace(/ plan$/, "");
    return [
      {
        key: profile.id,
        end,
        past,
        title: profile.subject_full_name || person.display_name || person.email || "Member",
        code: profile.member_code || "",
        detail: [label, when, formatIstDate(cover.until), profile.subject_mobile, person.email].filter(Boolean).join(" · "),
      },
    ];
  });

  lines.sort((a, b) => a.end - b.end);
  const total = lines.length;
  const start = (page - 1) * DESK_PAGE_SIZE;
  const pageLines = lines.slice(start, start + DESK_PAGE_SIZE);
  const countLabel = show === "ending" ? "ending this week" : show === "expired" ? "expired" : "to follow up";

  return (
    <section className="desk-panel">
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Renew</p>
          <h2>Members</h2>
        </div>
        <p>
          {total} {countLabel}
        </p>
      </header>
      <form className="desk-id-search" action="/desk/ending" method="get">
        <AutoSelect
          name="show"
          label="Show"
          value={show}
          options={[
            { id: "both", label: "Ending and expired" },
            { id: "ending", label: "Ending this week" },
            { id: "expired", label: "Expired" },
          ]}
        />
        <SendAllRenewAlerts profileIds={lines.map((row) => row.key)} />
      </form>
      {pageLines.length ? (
        <ul className="desk-renew-list">
          {pageLines.map((row) => (
            <li key={row.key} className="desk-renew-row">
              <Link href={`/desk/people?open=${row.key}`} className="desk-renew-who">
                <strong>{row.title}</strong>
                {row.code ? <span>{row.code}</span> : null}
              </Link>
              <p>{row.detail}</p>
              <SendRenewAlert profileId={row.key} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="desk-empty">No members in this list.</p>
      )}
      <DeskPager path="/desk/ending" page={page} count={total} extra={{ show }} always />
    </section>
  );
}
