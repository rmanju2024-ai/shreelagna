import { removeShortlistedProfile } from "./actions";
import { loadShortlist } from "./shortlist-data";
import { ListActionButton } from "./list-action-button";
import { SafetyFlash } from "@/app/browse/safety-flash";
import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { yearsFromDob } from "@/lib/profile/completeness";
import { displayFirstName } from "@/lib/profile/options";
import { createServiceClient } from "@/lib/supabase/server";
import { btnPrimary } from "@/lib/ui/classes";
import Link from "next/link";
import { redirect } from "next/navigation";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { profileOpenHref } from "@/lib/ui/dismiss";

export default async function ShortlistPage({ searchParams }: { searchParams: Promise<{ safety?: string }> }) {
  await redirectHouseFromMemberSurface();
  const { safety } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/shortlist");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  if (lockKind) {
    return (
      <PageShell>
        <BackToAccount />
        <ListingLockPanel kind={lockKind} surface="shortlist" />
      </PageShell>
    );
  }
  const { ids, profiles, photos, failed } = await loadShortlist(supabase, createServiceClient() ?? supabase, working.id);

  return (
    <PageShell>
      <BackToAccount />
      <div className="sx-stage">
        <header className="page-head-panel">
          <p className="browse-kicker">Your picks</p>
          <h1>Shortlisted profiles</h1>
          <p className="set-lead">Keep thoughtful possibilities together. Your list stays private; they get an alert that you shortlisted them.</p>
        </header>
        <SafetyFlash code={safety} />
        {failed ? (
          <p className="safety-flash is-warn" role="status">
            Some shortlist information could not load. <Link href="/app/shortlist">Try again</Link>
          </p>
        ) : null}
        {ids.length ? (
          <ul className="list-cards is-hub">
            {ids.map((id) => {
              const profile = profiles.get(id);
              const photo = publicMediaUrl(photos.get(id));
              const name = profile ? displayFirstName(profile.subject_full_name ?? "Member") : "Profile unavailable";
              const age = profile?.date_of_birth ? yearsFromDob(profile.date_of_birth) : null;
              const place = [profile?.current_city, profile?.current_state, profile?.current_country].filter(Boolean).join(", ");
              const summary = [age != null ? `${age} yrs` : null, place].filter(Boolean).join(" · ");
              const copy = (
                <>
                  <span className="list-card-photo">
                    {photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photo} alt="" loading="lazy" />
                    ) : (
                      <b aria-hidden="true">{profile ? name.slice(0, 1) : "—"}</b>
                    )}
                  </span>
                  <span className="list-card-copy">
                    <strong>{name}</strong>
                    {summary ? <small>{summary}</small> : null}
                  </span>
                </>
              );
              return (
                <li key={id} className="list-card">
                  {profile ? (
                    <Link href={profileOpenHref(id, "shortlist")} className="list-card-main" prefetch={false}>{copy}</Link>
                  ) : <div className="list-card-main">{copy}</div>}
                  <form action={removeShortlistedProfile.bind(null, working.id, id)}>
                    <ListActionButton label="Remove" busy="Removing…" name={`Remove ${name} from shortlist`} />
                  </form>
                </li>
              );
            })}
          </ul>
        ) : failed ? null : (
          <div className="gz-state-card">
            <p>No shortlisted profiles yet. Tap <b>♥ Shortlist</b> on a profile to save it here.</p>
            <Link href="/browse" className={btnPrimary}>Open Discover</Link>
          </div>
        )}
      </div>
    </PageShell>
  );
}
