import Link from "next/link";
import { BannerGreeting } from "@/components/home/banner-greeting";
import { FirstProfileGate } from "@/components/home/first-profile-gate";
import { setActiveProfile } from "@/app/app/profiles/actions";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { publicMediaUrl } from "@/lib/match/inbox-card";
import { resolveMembership, type Membership, type PaidRow } from "@/lib/membership/access";
import { canAddProfile, MAX_PROFILES_PER_ACCOUNT } from "@/lib/profile/caps";
import { isAdminRole, isStaffRole } from "@/lib/desk/access";
import { parkHouseProfiles } from "@/lib/profile/house-account";
import { KindMark } from "@/components/kind-mark";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { workingProfileId } from "@/lib/profile/working-profile";
import { memberHoldGuide } from "@/lib/desk/media-review";
import { recordCollapsibleNotice, recordStaffReviewNotice } from "@/lib/notify/house-notice";
import { clearExpertNote } from "@/app/app/profiles/clear-note";
import { NoteWatch } from "@/components/home/note-watch";
import { formatIstDate } from "@/lib/time/ist";
import { createServiceClient } from "@/lib/supabase/server";
import { btnHero, btnHeroGhost, btnGhost, btnPrimary } from "@/lib/ui/classes";

type Stats = { views: number; interestsIn: number; interestsOut: number; chats: number };

function emptyStats(): Stats {
  return { views: 0, interestsIn: 0, interestsOut: 0, chats: 0 };
}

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
  const { supabase, user } = await getAuth();
  if (!supabase || !user) return null;
  const me = await ensureAppUser(supabase, user);
  if (!me) return null;

  const house = isStaffRole(me.role);
  if (house) {
    await parkHouseProfiles(supabase, me.id, me.role);
    return (
      <div className="home-family">
        <BannerGreeting asMember />
        <section className="house-hold" aria-label="Desk logins do not create a profile">
          <p className="house-hold-kicker">{isAdminRole(me.role) ? "Admin" : "Staff"}</p>
          <h2>{isAdminRole(me.role) ? "Admin login" : "Staff login"}</h2>
          <p>No profile on this Gmail.</p>
        </section>
      </div>
    );
  }
  const listed = await listOwnProfiles(supabase, me.id);
  const ids = listed.map((row) => row.id);
  const working = workingProfileId(me.active_profile_id, ids);
  const needPick = listed.length > 1 && !working;
  const room = canAddProfile(listed.length);

  if (!listed.length) {
    return (
      <div className="home-family">
        <BannerGreeting asMember />
        <FirstProfileGate compact />
      </div>
    );
  }

  const solo = listed.length === 1;
  const stats = new Map<string, Stats>();
  for (const id of ids) stats.set(id, emptyStats());
  const db = createServiceClient() ?? supabase;
  const [views, rec, sen, threads, photos, rejectedMedia, paidRows, lockRows, reviewNotes] = await Promise.all([
    supabase.from("profile_views").select("viewed_profile_id").in("viewed_profile_id", ids),
    supabase.from("interests").select("to_profile_id").in("to_profile_id", ids),
    supabase.from("interests").select("from_profile_id").in("from_profile_id", ids),
    supabase.from("threads").select("profile_a, profile_b").or(`profile_a.in.(${ids.join(",")}),profile_b.in.(${ids.join(",")})`),
    db.from("media").select("profile_id, storage_path, is_primary, status").in("profile_id", ids).eq("kind", "photo").neq("status", "rejected").order("created_at"),
    db.from("media").select("profile_id, kind, review_reason").in("profile_id", ids).eq("status", "rejected"),
    db.from("memberships").select("profile_id, plan_code, status, starts_at, ends_at").eq("user_id", me.id).eq("status", "active"),
    supabase.from("profiles").select("id, hide_photo_until_accept, is_complete, phone_otp_verified_at").in("id", ids),
    db.from("profiles").select("id, trust_review_note").in("id", ids),
  ]);
  const paidByProfile = new Map<string, PaidRow>();
  for (const row of paidRows.data ?? []) {
    const pid = String((row as { profile_id?: string | null }).profile_id ?? "");
    if (pid) paidByProfile.set(pid, row as PaidRow);
  }
  for (const row of views.data ?? []) {
    const key = String((row as { viewed_profile_id: string }).viewed_profile_id);
    const cur = stats.get(key) ?? emptyStats();
    cur.views += 1;
    stats.set(key, cur);
  }
  for (const row of rec.data ?? []) {
    const key = String((row as { to_profile_id: string }).to_profile_id);
    const cur = stats.get(key) ?? emptyStats();
    cur.interestsIn += 1;
    stats.set(key, cur);
  }
  for (const row of sen.data ?? []) {
    const key = String((row as { from_profile_id: string }).from_profile_id);
    const cur = stats.get(key) ?? emptyStats();
    cur.interestsOut += 1;
    stats.set(key, cur);
  }
  for (const row of threads.data ?? []) {
    const a = String((row as { profile_a: string }).profile_a);
    const b = String((row as { profile_b: string }).profile_b);
    for (const key of [a, b]) {
      if (!stats.has(key)) continue;
      const cur = stats.get(key) ?? emptyStats();
      cur.chats += 1;
      stats.set(key, cur);
    }
  }
  const photoHeld = new Set(
    (lockRows.data ?? [])
      .filter((row) => (row as { hide_photo_until_accept?: boolean | null }).hide_photo_until_accept !== false)
      .map((row) => String((row as { id: string }).id)),
  );
  const photoOf = new Map<string, string>();
  for (const row of photos.data ?? []) {
    const id = String((row as { profile_id: string }).profile_id);
    const path = (row as { storage_path?: string | null; is_primary?: boolean }).storage_path;
    if (!path) continue;
    if ((row as { is_primary?: boolean }).is_primary || !photoOf.has(id)) photoOf.set(id, path);
  }
  const holdPoints: { profileId: string; id: string; text: string; mark?: string; actions: { href: string; label: string }[] }[] = [];
  const seenHold = new Set<string>();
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
      await recordCollapsibleNotice(db, {
        userId: me.id,
        kind: "media_hold",
        title: onHold ? "Your profile is on hold" : "Photograph not accepted",
        body: guide.text,
        href: editHref,
        forProfileId: profileId,
        matchProfileId: profileId,
      });
    }
    holdPoints.push({
      profileId,
      id: `hold-${profileId}-${holdPoints.length}`,
      text: guide.text,
      actions: [
        { href: editHref, label: guide.section === "about" ? "Update introduction" : "Upload a new photo" },
        { href: "/about?tab=requests", label: "Ask staff to look again" },
      ],
    });
  }
  for (const row of listed) {
    const note = (reviewNotes.data ?? []).find((item) => String((item as { id: string }).id) === row.id) as
      | { trust_review_note?: string | null }
      | undefined;
    const comment = note?.trust_review_note?.trim();
    if (comment && !seenHold.has(`note:${row.id}`)) {
      seenHold.add(`note:${row.id}`);
      await recordStaffReviewNotice(db, { userId: me.id, profileId: row.id, body: comment });
      holdPoints.push({
        profileId: row.id,
        id: `note-${row.id}`,
        text: comment,
        mark: "Expert's note",
        actions: [],
      });
    }
    if (row.status !== "on_hold" || seenHold.has(`notice:${row.id}`)) continue;
    holdPoints.push({
      profileId: row.id,
      id: `hold-${row.id}`,
      text: "Your profile is on hold. Ask staff to look again.",
      actions: [{ href: "/about?tab=requests", label: "Ask staff to look again" }],
    });
  }
  const workingRow = (lockRows.data ?? []).find((row) => String((row as { id: string }).id) === working) as
    | { phone_otp_verified_at?: string | null; is_complete?: boolean }
    | undefined;
  const phoneMissing = Boolean(working && workingRow && !workingRow.phone_otp_verified_at);
  const detailsMissing = Boolean(working && workingRow && workingRow.is_complete !== true);
  const finishText = [detailsMissing ? "Finish the required details." : "", phoneMissing ? "Confirm your mobile number." : ""]
    .filter(Boolean)
    .join(" ");
  const notes = [
    finishText
      ? { profileId: working as string, id: "finish", text: finishText, actions: [] as { href: string; label: string }[] }
      : null,
    ...holdPoints,
  ].filter((point): point is { profileId: string; id: string; text: string; mark?: string; actions: { href: string; label: string }[] } => Boolean(point));
  const importantGroups: { profileId: string; code: string; points: { id: string; text: string; mark?: string; actions: { href: string; label: string }[] }[] }[] = [];
  for (const note of notes) {
    let group = importantGroups.find((item) => item.profileId === note.profileId);
    if (!group) {
      const row = listed.find((profile) => profile.id === note.profileId);
      const code = row?.member_code || displayFirstName(row?.subject_full_name ?? "") || "Profile";
      group = { profileId: note.profileId, code, points: [] };
      importantGroups.push(group);
    }
    group.points.push({ id: note.id, text: note.text, mark: note.mark, actions: note.actions });
  }
  const finishHref = working ? `/app/profiles/${working}` : "/app/profiles/new";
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
      {needPick || pick ? (
        <p className="home-invite-line home-invite-pick">Choose a bride or groom</p>
      ) : null}
      {importantGroups.length ? (
          <section className="home-important" aria-label="Important notice">
            <p>Important notice</p>
            {importantGroups.map((group) => (
              <div key={group.profileId} className="home-important-group">
                {solo ? null : <span className="member-code">{group.code}</span>}
                <ul>
                  {group.points.map((point) => (
                    <li key={point.id}>
                      {point.mark ? <strong className="home-expert-note">{point.mark}</strong> : null}{" "}
                      {point.text}
                      {point.mark ? (
                        <form action={clearExpertNote} className="home-expert-ok">
                          <input type="hidden" name="id" value={group.profileId} />
                          <button type="submit">Okay</button>
                        </form>
                      ) : null}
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
            <Link href={finishHref}>Finish now</Link>
          </section>
        ) : null}
      <ul className={`home-family-grid${solo ? " is-solo" : ""}`}>
        {listed.map((row) => {
          const s = stats.get(row.id) ?? emptyStats();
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
          return (
            <li key={row.id} className={`home-family-card${on ? " is-on" : ""}${bride ? " is-bride" : " is-groom"}`}>
              <div className="home-family-photo-col">
                <div className="home-family-pic">
                  {photo ? <KindMark type={row.profile_type} className="home-kind-mark" /> : null}
                  <img
                    src={photo || (bride ? "/graphics/bride-rose.jpg" : "/graphics/groom-rose.jpg")}
                    alt={name}
                    width={120}
                    height={148}
                  />
                  {photoHeld.has(row.id) ? <p className="home-photo-held">Photo stays hidden</p> : null}
                </div>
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
                <Link href={house ? `/app/profiles/${row.id}?edit=1` : `/app/profiles/${row.id}`} className="home-family-name">
                  {name}
                </Link>
                <p className="home-family-place">
                  {[row.current_city, row.current_state, row.current_country].map((part) => part?.trim()).filter(Boolean).join(" - ") || "Place not set"}
                </p>
                <p className="home-family-code">
                  <span className="member-code">{row.member_code || "ID pending"}</span>
                </p>
                <p className="home-family-plan">
                  <b>{plan.name}</b>
                  <span>{plan.expiry}</span>
                </p>
                <dl>
                  <div>
                    <dt title="Profile views">Views</dt>
                    <dd>{s.views}</dd>
                  </div>
                  <div>
                    <dt title="Interests received">In</dt>
                    <dd>{s.interestsIn}</dd>
                  </div>
                  <div>
                    <dt title="Interests sent">Out</dt>
                    <dd>{s.interestsOut}</dd>
                  </div>
                  <div>
                    <dt title="Chat threads">Chats</dt>
                    <dd>{s.chats}</dd>
                  </div>
                </dl>
                {solo ? null : on ? (
                  <button type="button" className={btnPrimary} disabled>
                    In use
                  </button>
                ) : (
                  <form action={setActiveProfile}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="next" value="/" />
                    <button type="submit" className={btnGhost}>
                      Switch
                    </button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {solo ? (
        <div className="home-invite-actions home-family-cta">
          <Link href={house ? `/app/profiles/${listed[0].id}?edit=1` : `/app/profiles/${listed[0].id}`} className={btnHero}>
            {house ? "Edit profile" : "Open profile"}
          </Link>
          {house ? null : (
          <Link href="/browse" className={btnHeroGhost}>
            Find a match
          </Link>
          )}
          {room && !house ? (
            <Link href="/app/profiles/new" className={btnGhost}>
              Add another
            </Link>
          ) : null}
        </div>
      ) : null}
      <p className="home-family-cap">
        {listed.length} of {MAX_PROFILES_PER_ACCOUNT} profiles
        {room && !house ? (
          <>
            {" · "}
            <Link href="/app/profiles/new">Add another</Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
