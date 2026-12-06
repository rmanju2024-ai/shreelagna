import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { deskPage, deskRange } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDate } from "@/lib/time/ist";
import { btnGhost, cardClass } from "@/lib/ui/classes";
import Link from "next/link";

type StartedRow = {
  id: string;
  email?: string | null;
  display_name?: string | null;
  created_at?: string | null;
  last_seen_at?: string | null;
  last_login_at?: string | null;
  draft_id: string | null;
  member_code?: string | null;
  profile_type?: string | null;
};

export default async function DeskStartedPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const desk = await requireDesk("/desk/started");
  if (!desk.allowed) return null;
  const page = deskPage((await searchParams).page);
  const { from, to } = deskRange(page);
  const db = createServiceClient() ?? desk.supabase;
  let loaded = false;
  let shown: StartedRow[] = [];
  let total = 0;
  try {
    const result = await db
      .rpc("desk_started_queue", {}, { count: "exact" })
      .order("activity_at", { ascending: false, nullsFirst: false })
      .order("id")
      .range(from, to);
    loaded = Boolean(result && !result.error);
    shown = (result?.data ?? []) as StartedRow[];
    total = result?.count ?? shown.length;
  } catch (error) {
    console.error("Desk started queue failed", error);
    loaded = false;
  }

  return (
    <section className="desk-panel">
      <DeskLane kind="queue" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Review</p>
          <h2>Started</h2>
        </div>
        {loaded ? <p>{total} waiting</p> : null}
      </header>
      {!loaded ? <p className="desk-empty" role="status">Could not load started profiles. Refresh to try again.</p> : shown.length ? (
        <ul className="desk-ticket-list">
          {shown.map((account) => {
            const seen = account.last_seen_at || account.last_login_at || account.created_at;
            return (
              <li key={account.id} className={`${cardClass} card-3d desk-ticket-row desk-profile-row`}>
                <div className="desk-profile-identity">
                  <span
                    className="desk-ticket-name"
                    title={account.display_name || account.email || "Member"}
                  >
                    {account.display_name || account.email || "Member"}
                  </span>
                  <span className="desk-profile-sub">
                    <span className={`desk-pill ${account.draft_id ? "is-hold" : "is-new"}`}>
                      {account.draft_id ? "Draft" : "No profile"}
                    </span>
                    <span className="desk-ticket-meta">
                      {account.email || "No Google account"}
                      {account.member_code ? ` · ${account.member_code}` : ""}
                      {account.profile_type === "vadhu" ? " · Bride" : account.profile_type === "vara" ? " · Groom" : ""}
                      {seen ? ` · ${formatIstDate(new Date(String(seen)))}` : ""}
                    </span>
                  </span>
                </div>
                {account.draft_id ? (
                  <div className="desk-ticket-ops desk-profile-actions">
                    <Link href={`/desk/people?open=${account.draft_id}&peek=edit`} prefetch={false} className={btnGhost}>
                      Open
                    </Link>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="desk-empty">No one is waiting on a first profile.</p>
      )}
      {loaded ? <DeskPager path="/desk/started" page={page} count={total} /> : null}
    </section>
  );
}
