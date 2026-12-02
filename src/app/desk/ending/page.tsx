import Link from "next/link";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { planByCode } from "@/lib/membership/catalog";
import { fetchPlans } from "@/lib/membership/load";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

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

export default async function DeskEndingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const desk = await requireDesk("/desk/ending");
  if (!desk.allowed) return null;
  const page = deskPage((await searchParams).page);
  const { from, to } = deskRange(page);
  const now = new Date();
  const until = new Date(now.getTime() + WEEK_MS);
  const db = createServiceClient() ?? desk.supabase;
  const listed = await db
    .from("memberships")
    .select("id, user_id, plan_code, ends_at", { count: "exact" })
    .eq("status", "active")
    .neq("source", "welcome")
    .gte("ends_at", now.toISOString())
    .lte("ends_at", until.toISOString())
    .order("ends_at", { ascending: true })
    .range(from, to);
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

  return (
    <section className="desk-panel">
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Ending</p>
          <h2>This week</h2>
        </div>
        <p>
          {total} active {total === 1 ? "plan" : "plans"}
        </p>
      </header>
      <p className="browse-saved-note">
        Paid plans that are still active and end within 7 days. Open the member, send the Plan ending note, or call.
      </p>
      {covers.length ? (
        <ul className="desk-file-hits">
          {covers.map((row) => {
            const person = people.get(row.user_id);
            const plan = planByCode(row.plan_code, catalog);
            const theirs = profiles.filter((profile) => profile.created_by === row.user_id);
            return (
              <li key={row.id}>
                <article className="desk-file-hit">
                  <span className="desk-file-hit-copy">
                    <strong>{person?.display_name || person?.email || "Member"}</strong>
                    <small>
                      {plan?.name || row.plan_code} · ends {formatIstDateTime(row.ends_at)}
                      {person?.email ? ` · ${person.email}` : ""}
                    </small>
                    {theirs.map((profile) => (
                      <small key={profile.id}>
                        <Link href={`/desk/people?open=${profile.id}`}>
                          {[profile.member_code, profile.subject_full_name || "Unnamed"].filter(Boolean).join(" · ")}
                        </Link>
                        {profile.subject_mobile ? ` · ${profile.subject_mobile}` : ""}
                      </small>
                    ))}
                  </span>
                </article>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="desk-empty">No active plan ends in the next 7 days.</p>
      )}
      <DeskPager path="/desk/ending" page={page} count={total} always />
    </section>
  );
}
