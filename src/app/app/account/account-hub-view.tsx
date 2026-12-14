import Link from "next/link";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { HouseCrest } from "@/components/house-crest";
import { accountGroupsForStatus } from "@/lib/account/hub";
import { unreadLabel } from "@/lib/match/chat-ui";
import type { PlanMark } from "@/lib/membership/account-plan";
import { listingLockAccessCopy, listingLockKind, type ListingLockKind } from "@/lib/profile/visibility";

export type AccountProfileChip = { label: string; href?: string; switchable?: boolean };

export function AccountHubView({
  profile, planMarks, live, staff, openRequests, loadFailed, listingStatus = null,
}: {
  profile: AccountProfileChip | null;
  planMarks: PlanMark[];
  live: boolean;
  staff: boolean;
  openRequests: number;
  loadFailed: boolean;
  listingStatus?: string | null;
}) {
  const lockKind: ListingLockKind | null = listingLockKind(listingStatus);
  const groups = accountGroupsForStatus(listingStatus);
  const lockCopy = lockKind ? listingLockAccessCopy(lockKind) : null;
  const profileName = profile ? (
    <>
      <span>Profile</span>
      <strong>{profile.label}</strong>
      {profile.href ? <i className="account-hub-profile-arrow" aria-hidden>→</i> : null}
    </>
  ) : null;
  const showsUsage = planMarks.some(({ id }) => id === "use");
  return (
    <div className="account-hub sx-stage">
      <header className="account-hub-head" aria-label="Account overview">
        <div className="account-hub-id">
          <div className="account-hub-title-row">
            <span className="account-hub-crest" aria-hidden><HouseCrest /></span>
            <h1>Account hub</h1>
          </div>
          {profile?.href ? (
            <Link
              href={profile.href}
              prefetch
              className="account-hub-owner"
              aria-label={profile.switchable ? `Profile: ${profile.label}. Switch profile` : undefined}
            >
              {profileName}
            </Link>
          ) : profile ? <p className="account-hub-owner">{profileName}</p> : null}
        </div>
        {planMarks.length ? (
          <Link href={staff ? "/desk/plans" : "/app/plans"} prefetch className="account-pulse-plan">
            <p className="browse-kicker">{live && !staff ? "Current plan" : "Membership"}</p>
            <ul>
              {planMarks.map((mark) => (
                <li key={mark.id} className={`is-${mark.tone}${mark.id === "days" ? " is-days" : ""}`}>
                  <span>{mark.hint}</span>
                  <strong>{mark.text}</strong>
                </li>
              ))}
            </ul>
            <small>{showsUsage ? "Each profile counts once when you reveal contact details or send interest." : staff ? "Open plans in Desk" : "View plans"}</small>
          </Link>
        ) : null}
      </header>
      {loadFailed ? (
        <p className="browse-flash is-warn" role="status">Couldn’t load all your profile and membership details. Refresh to try again.</p>
      ) : null}
      {lockCopy ? (
        <p className="browse-flash" role="status">{lockCopy.home}</p>
      ) : null}
      {!staff ? (
        <div className="account-hub-board">
          {groups.map((group) => (
            <section id={group.id} key={group.id} className="account-hub-panel">
              <header className="account-hub-panel-head">
                <p className="account-hub-section-kicker">{group.kicker}</p>
                <h2><FieldMark label={group.mark} />{group.title}</h2>
              </header>
              <ul className="account-hub-list">
                {group.items.map((item) => {
                  const mark = item.href === "/app/help?tab=requests" ? unreadLabel(openRequests) : "";
                  return (
                    <li key={item.href}>
                      <Link href={item.href} prefetch className={`account-hub-row${mark ? " has-badge" : ""}`}>
                        <em className="account-hub-ico" aria-hidden><FieldMark label={item.mark} /></em>
                        <span className="account-hub-row-copy">
                          <strong>{item.title}</strong>
                          <small>{item.text}</small>
                        </span>
                        {mark ? (
                          <b className="account-hub-badge">
                            <span aria-hidden>{mark}</span>
                            <span className="sr-only">{openRequests} open {openRequests === 1 ? "request" : "requests"}</span>
                          </b>
                        ) : null}
                        <span className="account-hub-go" aria-hidden>→</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}
