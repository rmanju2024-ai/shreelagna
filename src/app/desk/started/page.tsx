import { DeskLane } from "@/app/desk/desk-lane";
import { DeskPager } from "@/app/desk/desk-pager";
import { requireDesk } from "@/lib/desk/access";
import { DESK_PAGE_SIZE, deskPage } from "@/lib/desk/pager";
import { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { btnGhost, cardClass } from "@/lib/ui/classes";
import Link from "next/link";

type Account = {
  id: string;
  email?: string | null;
  display_name?: string | null;
  role?: string | null;
  created_at?: string | null;
  last_seen_at?: string | null;
  last_login_at?: string | null;
};

type Draft = {
  id: string;
  created_by?: string | null;
  subject_full_name?: string | null;
  member_code?: string | null;
  profile_type?: string | null;
  status?: string | null;
  is_complete?: boolean | null;
  updated_at?: string | null;
};

function isMember(role: string | null | undefined) {
  return role !== "service" && role !== "admin";
}

export default async function DeskStartedPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const desk = await requireDesk("/desk/started");
  if (!desk.allowed) return null;
  const page = deskPage((await searchParams).page);
  const db = createServiceClient() ?? desk.supabase;

  const { data: accounts } = await db
    .from("app_users")
    .select("id, email, display_name, role, created_at, last_seen_at, last_login_at")
    .order("last_seen_at", { ascending: false })
    .limit(400);

  const members = ((accounts ?? []) as Account[]).filter((row) => isMember(row.role));
  const ids = members.map((row) => row.id);
  const { data: profiles } = ids.length
    ? await db
        .from("profiles")
        .select("id, created_by, subject_full_name, member_code, profile_type, status, is_complete, updated_at")
        .in("created_by", ids)
    : { data: [] as Draft[] };

  const byOwner = new Map<string, Draft[]>();
  for (const row of (profiles ?? []) as Draft[]) {
    const owner = String(row.created_by ?? "");
    if (!owner) continue;
    const list = byOwner.get(owner) ?? [];
    list.push(row);
    byOwner.set(owner, list);
  }

  const waiting = members.flatMap((account) => {
    const owned = byOwner.get(account.id) ?? [];
    const finished = owned.some(
      (row) => row.status === "active" || row.status === "pending_review" || row.is_complete,
    );
    if (finished) return [];
    const draft =
      owned
        .filter((row) => row.status === "draft" || !row.status)
        .sort((a, b) => String(b.updated_at ?? "").localeCompare(String(a.updated_at ?? "")))[0] ?? null;
    if (!draft && owned.length) return [];
    return [{ account, draft }];
  });

  const from = (page - 1) * DESK_PAGE_SIZE;
  const shown = waiting.slice(from, from + DESK_PAGE_SIZE);

  return (
    <section className="desk-panel">
      <DeskLane kind="queue" />
      <header className="desk-panel-head">
        <div>
          <p className="browse-kicker">Review</p>
          <h2>Started</h2>
        </div>
        <p>{waiting.length} waiting</p>
      </header>
      <p className="desk-profile-nudge">
        These members signed in with Gmail and have not finished a profile. A draft stays private until they complete it and it is approved on Review. Reach them on the Gmail shown here. Do not approve, list, or match these files.
      </p>
      {shown.length ? (
        <ul className="desk-ticket-list">
          {shown.map(({ account, draft }) => {
            const seen = account.last_seen_at || account.last_login_at || account.created_at;
            return (
              <li key={account.id} className={`${cardClass} card-3d desk-ticket-row desk-profile-row`}>
                <div className="desk-ticket-row-main desk-profile-summary">
                  <div className="desk-ticket-row-head">
                    <span className="desk-ticket-name">{account.display_name || account.email || "Member"}</span>
                    <span className={`desk-pill ${draft ? "is-hold" : "is-new"}`}>
                      {draft ? "Draft" : "Signed in only"}
                    </span>
                  </div>
                  <span className="desk-ticket-meta">
                    <b>{account.email || "No Gmail"}</b>
                    {seen ? ` · Last seen ${formatIstDateTime(String(seen))}` : ""}
                  </span>
                  {draft ? (
                    <span className="desk-profile-nudge">
                      Started {draft.subject_full_name || "an unnamed profile"}
                      {draft.member_code ? ` · ${draft.member_code}` : ""}
                      {draft.profile_type ? ` · ${draft.profile_type}` : ""}
                    </span>
                  ) : (
                    <span className="desk-profile-nudge">No profile yet. They may be stuck before the first step.</span>
                  )}
                </div>
                {draft ? (
                  <div className="desk-ticket-ops desk-profile-actions">
                    <Link href={`/desk/people?open=${draft.id}&peek=edit`} className={btnGhost}>
                      Open draft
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
      <DeskPager path="/desk/started" page={page} count={waiting.length} />
    </section>
  );
}
