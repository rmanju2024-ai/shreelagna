import Link from "next/link";
import { AutoSelect } from "@/app/desk/auto-select";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { planByCode } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FILTERS = ["ending", "expired", "both"] as const;
type Filter = (typeof FILTERS)[number];

type Cover = {
  id: string;
  user_id: string;
  plan_code: string;
  ends_at: string;
};

type Person = { id: string; email: string; display_name: string | null };

type Profile = {
  id: string;
  created_by: string;
  member_code: string | null;
  subject_full_name: string | null;
  subject_mobile: string | null;
};

function pickedFilter(raw?: string): Filter {
  return FILTERS.includes(raw as Filter) ? (raw as Filter) : "both";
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
  const { from, to } = deskRange(page);
  const now = new Date();
  const until = new Date(now.getTime() + WEEK_MS).toISOString();
  const nowIso = now.toISOString();
  const db = createServiceClient() ?? desk.supabase;
  let request = db
    .from("memberships")
    .select("id, user_id, plan_code, ends_at", { count: "exact" })
    .eq("status", "active")
    .neq("source", "welcome")
    .not("ends_at", "is", null);
  if (show === "ending") request = request.gte("ends_at", nowIso).lte("ends_at", until);
  else if (show === "expired") request = request.lt("ends_at", nowIso);
  else request = request.lte("ends_at", until);
  const listed = await request.order("ends_at", { ascending: true }).range(from, to);
  const covers = (listed.data ?? []) as Cover[];
  const total = listed.count ?? covers.length;
  const userIds = [...new Set(covers.map((row) => row.user_id))];
  const [catalog, peopleResult, profilesResult] = await Promise.all([
    fetchPlans(db),
    userIds.length
      ? db.from("app_users").select("id, email, display_name").in("id", userIds)
      : Promise.resolve({ data: [] as Person[] }),
    userIds.length
      ? db
          .from("profiles")
          .select("id, created_by, member_code, subject_full_name, subject_mobile")
          .in("created_by", userIds)
      : Promise.resolve({ data: [] as Profile[] }),
  ]);
  const people = new Map(((peopleResult.data ?? []) as Person[]).map((row) => [row.id, row]));
  const profiles = (profilesResult.data ?? []) as Profile[];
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
      </form>
      <p className="browse-saved-note">Active paid plans only. Open the member to call or send a note.</p>
      {covers.length ? (
        <ul className="desk-file-hits">
          {covers.map((row) => {
            const person = people.get(row.user_id);
            const plan = planByCode(row.plan_code, catalog);
            const past = new Date(row.ends_at).getTime() < now.getTime();
            const theirs = profiles.filter((profile) => profile.created_by === row.user_id);
            return (
              <li key={row.id}>
                <article className="desk-file-hit">
                  <span className="desk-file-hit-copy">
                    <strong>{person?.display_name || person?.email || "Member"}</strong>
                    <small>
                      {plan?.name || row.plan_code} · {past ? "Expired" : "Ending"} {formatIstDateTime(row.ends_at)}
                      {person?.email ? ` · ${person.email}` : ""}
                    </small>
                    {theirs.length ? (
                      theirs.map((profile) => (
                        <small key={profile.id}>
                          <Link href={`/desk/people?open=${profile.id}`}>
                            {[profile.member_code, profile.subject_full_name || "Unnamed"].filter(Boolean).join(" · ")}
                          </Link>
                          {profile.subject_mobile ? ` · ${profile.subject_mobile}` : ""}
                        </small>
                      ))
                    ) : (
                      <small>No profile on this login.</small>
                    )}
                  </span>
                  <em className="desk-pill">{past ? "Expired" : "Ending"}</em>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="desk-empty">No members in this list.</p>
      )}
      <DeskPager path="/desk/ending" page={page} count={total} extra={{ show }} always />
    </section>
  );
}
