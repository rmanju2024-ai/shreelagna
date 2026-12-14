import { unblockProfile } from "@/app/app/safety/actions";
import { isLegacyMemberBlocks } from "@/app/app/safety/member-blocks";
import { collectInterestBatches, collectInterestRows } from "@/app/app/interests/interest-data";
import { ListActionButton } from "@/app/app/shortlist/list-action-button";
import { SafetyFlash } from "@/app/browse/safety-flash";
import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { displayFirstName } from "@/lib/profile/options";
import { createServiceClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";

export default async function BlockedProfilesPage({ searchParams }: { searchParams: Promise<{ safety?: string }> }) {
  const { safety } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/blocked");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  if (lockKind) {
    return (
      <PageShell>
        <BackToAccount />
        <ListingLockPanel kind={lockKind} surface="blocked" />
      </PageShell>
    );
  }
  const db = createServiceClient() ?? supabase;
  const list = (from: number, to: number) => supabase
    .from("member_blocks")
    .select("blocked_profile_id")
    .eq("blocker_profile_id", working.id)
    .order("created_at", { ascending: false }).order("blocked_profile_id").range(from, to);
  const filtered = await collectInterestRows((from, to) => list(from, to).eq("by_staff", false));
  const blocks = isLegacyMemberBlocks(filtered.error) ? await collectInterestRows(list) : filtered;
  const ids = blocks.data.map((row) => row.blocked_profile_id as string);
  const profiles = await collectInterestBatches(ids, (batch) =>
    db.from("profiles").select("id, subject_full_name").in("id", batch));
  const names = new Map(profiles.data.map((row) => [row.id, displayFirstName(row.subject_full_name ?? "Member")]));
  const failed = Boolean(blocks.error || profiles.error);

  return (
    <PageShell>
      <BackToAccount />
      <div className="sx-stage">
        <header className="page-head-panel">
          <p className="browse-kicker">Trust &amp; safety</p>
          <h1>Blocked profiles</h1>
          <p className="set-lead">You and the members you blocked cannot open each other&apos;s profiles. You can manage the blocks you placed here.</p>
        </header>
        <SafetyFlash code={safety} />
        {failed ? (
          <p className="safety-flash is-warn" role="status">
            Some blocked profile information could not load. <Link href="/app/blocked">Try again</Link>
          </p>
        ) : null}
        {ids.length ? (
          <ul className="list-cards is-hub">
            {ids.map((id) => {
              const name = names.get(id) || "Member";
              return (
                <li key={id} className="list-card">
                  <div className="list-card-main">
                    <span className="list-card-photo" aria-hidden="true">
                      <b>{name.slice(0, 1)}</b>
                    </span>
                    <span className="list-card-copy">
                      <strong>{name}</strong>
                      <small>Profile blocked</small>
                    </span>
                  </div>
                  <form action={unblockProfile.bind(null, working.id, id)}>
                    <ListActionButton label="Unblock" busy="Unblocking…" name={`Unblock ${name}`} />
                  </form>
                </li>
              );
            })}
          </ul>
        ) : failed ? null : (
          <div className="gz-state-card"><p>You have not blocked anyone. Learn how to block or report a member in the <Link href="/app/safety">Safety centre</Link>.</p></div>
        )}
      </div>
    </PageShell>
  );
}
