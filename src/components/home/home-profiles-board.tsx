import Link from "next/link";
import { BannerGreeting } from "@/components/home/banner-greeting";
import { FirstProfileGate } from "@/components/home/first-profile-gate";
import { MemberSafetyBrief } from "@/components/safety/member-safety-brief";
import { ProfileSwitchForm } from "@/components/profile-switch-form";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { resolveMembership, type Membership, type PaidRow } from "@/lib/membership/access";
import { canAddProfile, MAX_PROFILES_PER_ACCOUNT } from "@/lib/profile/caps";
import { isAdminRole, isStaffRole } from "@/lib/desk/access";
import { parkHouseProfiles } from "@/lib/profile/house-account";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { workingProfileId } from "@/lib/profile/working-profile";
import { listingLockAccessCopy, listingLockKind, matchingToolsLocked } from "@/lib/profile/visibility";
import { memberHoldGuide } from "@/lib/desk/media-review";
import { recordCollapsibleNotice, recordStaffReviewNotice } from "@/lib/notify/house-notice";
import { DismissHomeNotice, type HomeNoticeTarget } from "@/components/home/dismiss-home-notice";
import { NoteWatch } from "@/components/home/note-watch";
import { formatIstDate } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";
import { after } from "next/server";
import { isNextNavigationError } from "@/lib/next/navigation-error";
import { btnHero, btnHeroGhost, btnGhost, btnPrimary } from "@/lib/ui/classes";

type HomePoint = {
  profileId: string;
  id: string;
  text: string;
  mark?: string;
  dismiss?: HomeNoticeTarget;
  actions: { href: string; label: string }[];
};

function listingTitle(status: string | null | undefined) {
  switch (status) {
    case "pending_review":
      return "In review";
    case "active":
      return "Live Profile";
    case "hidden":
      return "Paused";
    case "on_hold":
      return "On hold";
    case "married":
      return "Marriage fixed";
    case "banned":
      return "Closed";
    default:
      return "Draft";
  }
}

function planLine(access: Membership) {
  const name = access.label.replace(/ plan$/i, "");
  if (!access.live) {
    return { name: access.lapsed ? "Licence ended" : name || "No plan", expiry: "Renew to send and open full profiles" };
  }
  if (!access.until) {
    return { name, expiry: "No expiry" };
  }
  const days = access.daysLeft === 1 ? "1 day left" : `${access.daysLeft} days left`;
  return { name, expiry: `Until ${formatIstDate(access.until)} · ${days}` };
}

export async function HomeProfilesBoard({ pick }: { pick?: boolean }) {
  try {
    return await HomeProfilesBoardInner({ pick });
  } catch (error) {
    if (isNextNavigationError(error)) throw error;
    return (
      <div className="home-family">
        <p className="home-invite-line">Home could not open just now.</p>
        <Link href="/app/account" className={btnPrimary}>Open account</Link>
      </div>
    );
  }
}

async function HomeProfilesBoardInner({ pick }: { pick?: boolean }) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return null;
  const me = await ensureAppUser(supabase, user);
  if (!me) throw new Error("Could not load the Home account");

  if (isStaffRole(me.role)) {
    await parkHouseProfiles(supabase, me.id, me.role);
    return (
      <div className="home-family">
        <BannerGreeting holdName />
        <section className="house-hold" aria-label="Desk logins do not create a profile">
          <p className="house-hold-kicker">{isAdminRole(me.role) ? "Admin" : "Staff"}</p>
          <h2>{isAdminRole(me.role) ? "Admin login" : "Staff login"}</h2>
          <p>No profile on this Google account.</p>
        </section>
      </div>
    );
  }
  const listed = await listOwnProfiles(supabase, me.id, { throwOnError: true });
  const ids = listed.map((row) => row.id);
  const working = workingProfileId(me.active_profile_id, ids);
  const needPick = listed.length > 1 && !working;
  const room = canAddProfile(listed.length);

  if (!listed.length) {
    return (
      <div className="home-family">
        <BannerGreeting asMember />
        <MemberSafetyBrief />
        <FirstProfileGate compact />
      </div>
    );
  }

  const solo = listed.length === 1;
  const db = createServiceClient() ?? supabase;
  const [photos, rejectedMedia, paidRows, profileRows, renewalNotes] = await Promise.all([
    db.from("media").select("profile_id, storage_path, is_primary, status").in("profile_id", ids).eq("kind", "photo").neq("status", "rejected").order("created_at"),
    db.from("media").select("profile_id, kind, review_reason").in("profile_id", ids).eq("status", "rejected"),
    db.from("memberships").select("profile_id, plan_code, status, starts_at, ends_at").eq("user_id", me.id).eq("status", "active"),
    supabase
      .from("profiles")
      .select("id, hide_photo_until_accept, is_complete, phone_otp_verified_at, trust_review_note")
      .in("id", ids),
    supabase.from("notices").select("id, for_profile_id, body")
      .eq("user_id", me.id).eq("kind", "renewal_reminder").is("read_at", null)
      .in("for_profile_id", ids).order("created_at", { ascending: false }).limit(24),
  ]);
  const lockRows = profileRows;
  const reviewNotes = profileRows;
  const paidByProfile = new Map<string, PaidRow>();
  for (const row of paidRows.data ?? []) {
    const pid = String((row as { profile_id?: string | null }).profile_id ?? "");
    if (pid) paidByProfile.set(pid, row as PaidRow);
  }
  const photoHeld = new Set(
    (lockRows.data ?? [])
      .filter((row) => (row as { hide_photo_until_accept?: boolean | null }).hide_photo_until_accept !== false)
      .map((row) => String((row as { id: string }).id)),
  );
  const photoOf = new Map<string, string>();
  const approvedPhoto = new Set<string>();
  for (const row of photos.data ?? []) {
    const id = String((row as { profile_id: string }).profile_id);
    const path = (row as { storage_path?: string | null; is_primary?: boolean }).storage_path;
    if ((row as { status?: string | null }).status === "approved") approvedPhoto.add(id);
    if (!path) continue;
    if ((row as { is_primary?: boolean }).is_primary || !photoOf.has(id)) photoOf.set(id, path);
  }
  const holdPoints: HomePoint[] = [];
  const seenHold = new Set<string>();
  const laterNotices: (() => Promise<unknown>)[] = [];
  const needsReview = listed.filter((row) => row.status === "active" && !approvedPhoto.has(row.id));
  if (needsReview.length) {
    laterNotices.push(async () => {
      await db
        .from("profiles")
        .update({ status: "pending_review" })
        .in(
          "id",
          needsReview.map((row) => row.id),
        );
    });
    for (const row of needsReview) row.status = "pending_review";
  }
  // Drafts can lag after mobile verify / media upload — recompute and promote into staff review.
  const draftRows = listed.filter((row) => row.status === "draft" || !row.status);
  if (draftRows.length) {
    const { syncOwnDraftReviewStatus } = await import("@/app/app/profiles/actions");
    await Promise.all(
      draftRows.map(async (row) => {
        const synced = await syncOwnDraftReviewStatus(row.id);
        if (synced?.status) row.status = synced.status;
      }),
    );
  }
  for (const item of rejectedMedia.data ?? []) {
    const profileId = String((item as { profile_id?: string }).profile_id ?? "");
    const reason =
      typeof (item as { review_reason?: string }).review_reason === "string"
        ? (item as { review_reason: string }).review_reason
        : null;
    const kind = String((item as { kind?: string }).kind ?? "photo");
    const row = listed.find((profile) => profile.id === profileId);
    const onHold = row?.status === "on_hold";
    const guide = memberHoldGuide(reason, kind, onHold);
    const key = `${profileId}:${guide.text}`;
    if (seenHold.has(key)) continue;
    seenHold.add(key);
    const editHref = `/app/profiles/${profileId}?edit=1&section=${guide.section}`;
    if (row && !seenHold.has(`notice:${profileId}`)) {
      seenHold.add(`notice:${profileId}`);
      laterNotices.push(() =>
        recordCollapsibleNotice(db, {
          userId: me.id,
          kind: "media_hold",
          title: onHold ? "Your profile is on hold" : "Photograph not accepted",
          body: guide.text,
          href: editHref,
          forProfileId: profileId,
          matchProfileId: profileId,
        }),
      );
    }
    holdPoints.push({
      profileId,
      id: `hold-${profileId}-${holdPoints.length}`,
      text: guide.text,
      actions: [
        { href: editHref, label: guide.section === "about" ? "Update introduction" : "Upload a new photo" },
        { href: "/about?tab=help&topic=profile", label: "Ask staff to look again" },
      ],
    });
  }
  for (const row of listed) {
    const note = (reviewNotes.data ?? []).find((item) => String((item as { id: string }).id) === row.id) as
      | { trust_review_note?: string | null }
      | undefined;
    const rawComment = note?.trust_review_note;
    const comment = rawComment?.trim();
    if (rawComment && comment && !seenHold.has(`note:${row.id}`)) {
      seenHold.add(`note:${row.id}`);
      const profileId = row.id;
      laterNotices.push(() => recordStaffReviewNotice(db, { userId: me.id, profileId, body: comment }));
      holdPoints.push({
        profileId: row.id,
        id: `note-${row.id}`,
        text: comment,
        mark: "Expert's note",
        dismiss: { kind: "expert", id: row.id, note: rawComment },
        actions: [],
      });
    }
    if (row.status !== "on_hold" || seenHold.has(`notice:${row.id}`)) continue;
    holdPoints.push({
      profileId: row.id,
      id: `hold-${row.id}`,
      text: "Your profile is on hold. Ask staff to look again.",
      actions: [{ href: "/about?tab=help&topic=profile", label: "Ask staff to look again" }],
    });
  }
  const workingRow = (lockRows.data ?? []).find((row) => String((row as { id: string }).id) === working) as
    | { phone_otp_verified_at?: string | null; is_complete?: boolean }
    | undefined;
  for (const reminder of renewalNotes.data ?? []) {
    const profileId = reminder.for_profile_id;
    if (!profileId || seenHold.has(`renewal:${profileId}`)) continue;
    seenHold.add(`renewal:${profileId}`);
    holdPoints.push({
      profileId,
      id: `renewal-${reminder.id}`,
      text: reminder.body,
      mark: "Renewal reminder",
      dismiss: { kind: "renewal", id: reminder.id },
      actions: profileId === working ? [{ href: "/app/plans", label: "View plans" }] : [],
    });
  }
  const phoneMissing = Boolean(working && workingRow && !workingRow.phone_otp_verified_at);
  const detailsMissing = Boolean(working && workingRow && workingRow.is_complete !== true);
  const finishText = [detailsMissing ? "Finish the required details." : "", phoneMissing ? "Confirm your mobile number." : ""]
    .filter(Boolean)
    .join(" ");
  const notes: HomePoint[] = [...holdPoints];
  for (const row of listed) {
    const lockKind = listingLockKind(row.status);
    if (!lockKind || seenHold.has(`lock:${row.id}`)) continue;
    seenHold.add(`lock:${row.id}`);
    const lockCopy = listingLockAccessCopy(lockKind);
    notes.unshift({
      profileId: row.id,
      id: `lock-${row.id}`,
      text: lockCopy.home,
      mark: lockCopy.title,
      actions: lockKind === "closed" ? [{ href: "/about?tab=help", label: "Help & support" }] : [],
    });
  }
  if (working && finishText && !matchingToolsLocked(listed.find((row) => row.id === working)?.status)) {
    notes.unshift({
      profileId: working,
      id: "finish",
      text: finishText,
      actions: [{ href: `/app/profiles/${working}`, label: "Finish now" }],
    });
  }
  const importantGroups: { profileId: string; name: string; code: string; points: HomePoint[] }[] = [];
  for (const note of notes) {
    let group = importantGroups.find((item) => item.profileId === note.profileId);
    if (!group) {
      const row = listed.find((profile) => profile.id === note.profileId);
      const name = displayFirstName(row?.subject_full_name ?? "") || "Profile";
      const code = row?.member_code?.trim() || "ID pending";
      group = { profileId: note.profileId, name, code, points: [] };
      importantGroups.push(group);
    }
    group.points.push(note);
  }
  if (laterNotices.length) {
    after(async () => {
      for (const write of laterNotices) await write();
    });
  }
  return (
    <div className="home-family">
      <NoteWatch
        ids={ids}
        seen={(reviewNotes.data ?? [])
          .map((row) => `${(row as { id: string }).id}:${String((row as { trust_review_note?: string | null }).trust_review_note ?? "").trim()}`)
          .sort()
          .join("|")}
      />
      <BannerGreeting asMember holdName />
      <MemberSafetyBrief />
      {needPick || pick ? (
        <p className="home-invite-line home-invite-pick">Choose a bride or groom</p>
      ) : null}
      {importantGroups.length ? (
          <section className="home-important" aria-label="Important notice">
            <p>Important notice</p>
            {importantGroups.map((group) => (
              <div key={group.profileId} className="home-important-group">
                <p className="home-important-who">
                  <strong>
                    {group.name}
                    <span className="home-important-who-sep" aria-hidden="true">
                      {" "}
                      —{" "}
                    </span>
                    <span className="home-important-who-id">{group.code}</span>
                  </strong>
                </p>
                <ul>
                  {group.points.map((point) => (
                    <li key={point.id}>
                      {point.mark ? <strong className="home-expert-note">{point.mark}</strong> : null}{" "}
                      {point.text}
                      {point.dismiss ? <DismissHomeNotice target={point.dismiss} /> : null}
                      {point.actions.length ? (
                        <span className="home-important-acts">
                          {point.actions.map((action) => (
                            <Link key={action.label} href={action.href}>
                              {action.label}
                            </Link>
                          ))}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}
      <ul className={`home-family-grid${solo ? " is-solo" : ""}`}>
        {listed.map((row) => {
          const on = row.id === working;
          const bride = row.profile_type !== "vara";
          const photo = publicMediaUrl(photoOf.get(row.id));
          const name = displayFirstName(row.subject_full_name ?? "") || "Profile";
          const paid = paidByProfile.get(row.id) ?? null;
          const plan = planLine(
            resolveMembership({
              role: me.role,
              welcomeStartedAt: row.created_at,
              welcomeDays: me.welcome_days,
              paid,
            }),
          );
          const profileHref = `/app/profiles/${row.id}`;
          return (
            <li key={row.id} className={`home-family-card${on ? " is-on" : ""}${bride ? " is-bride" : " is-groom"}`}>
              <div className="home-family-photo-col">
                <Link href={profileHref} className="home-family-pic" aria-label={`Open ${name} profile`}>
                  {photo ? (
                    <img src={photo} alt="" width={120} height={148} />
                  ) : (
                    <span aria-hidden>{name.slice(0, 1)}</span>
                  )}
                  {photoHeld.has(row.id) ? <p className="home-photo-held">Photo stays hidden</p> : null}
                </Link>
              </div>
              <div className="home-family-meta">
                <div className="home-family-badges">
                  <span className={`home-profile-kind is-${bride ? "bride" : "groom"}`}>
                    {profileKindLabel(row.profile_type)}
                  </span>
                  <span className={`home-profile-status is-${row.status || "draft"}`}>
                    {listingTitle(row.status)}
                  </span>
                </div>
                <Link href={profileHref} className="home-family-name">
                  {name}
                </Link>
                <p className="home-family-place">
                  {[row.current_city, row.current_state, row.current_country].map((part) => part?.trim()).filter(Boolean).join(" - ") || "Place not set"}
                </p>
                <p className="home-family-code">
                  <Link href={profileHref} className="member-code">
                    {row.member_code || "ID pending"}
                  </Link>
                </p>
                <p className="home-family-plan">
                  <b>{plan.name}</b>
                  <span>{plan.expiry}</span>
                </p>
                {solo ? null : on ? (
                  <button type="button" className={btnPrimary} disabled>
                    In use
                  </button>
                ) : (
                  <ProfileSwitchForm profileId={row.id} next="/" className={btnGhost} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {solo ? (
        <div className="home-invite-actions home-family-cta">
          <Link href={`/app/profiles/${listed[0].id}`} className={btnHero}>
            Open profile
          </Link>
          <Link href="/browse" className={btnHeroGhost}>
            Find a match
          </Link>
          {room ? (
            <Link href="/app/profiles/new" className={btnGhost}>
              Add another
            </Link>
          ) : null}
        </div>
      ) : null}
      <p className="home-family-cap">
        {listed.length} of {MAX_PROFILES_PER_ACCOUNT} profiles
        {room ? (
          <>
            {" · "}
            <Link href="/app/profiles/new">Add another</Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
