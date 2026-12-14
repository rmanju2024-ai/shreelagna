import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ProfilePortrait } from "@/app/app/profiles/profile-portrait";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { canEditMemberProfile, isStaffRole } from "@/lib/desk/access";
import { parkHouseProfiles } from "@/lib/profile/house-account";
import { isProfileEditTarget, portraitTabForSection } from "@/lib/profile/sections";
import { matchingToolsLocked } from "@/lib/profile/visibility";
import { createServiceClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";

function nestedName(value: unknown): string | undefined {
  if (Array.isArray(value) && value[0] && typeof value[0] === "object" && value[0] && "name" in value[0]) {
    return String((value[0] as { name: unknown }).name);
  }
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name: unknown }).name);
  }
  return undefined;
}

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; edit?: string; saved?: string; section?: string; tab?: string }>;
}) {
  const [{ id }, query, auth] = await Promise.all([params, searchParams, getAuth()]);
  const { supabase, user } = auth;
  if (!supabase || !user) redirect(`/login?next=/app/profiles/${id}`);
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const house = isStaffRole(me.role);
  const db = house ? (createServiceClient() ?? supabase) : supabase;
  const showForm = Boolean(query.error) || query.edit === "1";

  if (!showForm) {
    const peekRes = await db.from("profiles").select("id, created_by, status").eq("id", id).maybeSingle();
    if (peekRes.error) throw new Error("Couldn't open this profile just now. Try again.");
    let peek = peekRes.data;
    if (!peek && /^(SL\d{6,}|MC-[A-Z]{2}-[FMX]-\d{6,8})$/i.test(id)) {
      const byCode = await db.from("profiles").select("id, created_by, status").eq("member_code", id.toUpperCase()).maybeSingle();
      if (byCode.error) throw new Error("Couldn't open this profile just now. Try again.");
      peek = byCode.data;
    }
    if (peek && peek.created_by === me.id && house) {
      await parkHouseProfiles(db, me.id, me.role);
      redirect("/");
    }
    if (peek && peek.created_by === me.id) {
      const locked = matchingToolsLocked(peek.status);
      const { BrowseProfileView } = await import("@/app/browse/browse-profile-view");
      return (
        <PageShell full>
          <BrowseProfileView
            params={Promise.resolve({ id: String(peek.id) })}
            searchParams={Promise.resolve({})}
            editHref={locked ? undefined : `/app/profiles/${peek.id}?edit=1`}
          />
        </PageShell>
      );
    }
  }

  const [profileJoin, media] = await Promise.all([
    db
      .from("profiles")
      .select("*, religions(name), communities(name)")
      .eq("id", id)
      .maybeSingle(),
    db.from("media").select("id, kind, storage_path, status").eq("profile_id", id).order("created_at"),
  ]);
  let profile = profileJoin.error ? null : profileJoin.data;
  if (!profile) {
    const plain = await db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (plain.error) profile = null;
    profile = plain.data;
  }
  if (!profile && /^(SL\d{6,}|MC-[A-Z]{2}-[FMX]-\d{6,8})$/i.test(id)) {
    const byCode = await db
      .from("profiles")
      .select("*, religions(name), communities(name)")
      .eq("member_code", id.toUpperCase())
      .maybeSingle();
    if (!byCode.error) profile = byCode.data;
    if (!profile) {
      const plainCode = await db.from("profiles").select("*").eq("member_code", id.toUpperCase()).maybeSingle();
      if (plainCode.error) profile = null;
      profile = plainCode.data;
    }
  }
  const mediaRows = media.error ? [] : media.data;

  if (!profile) notFound();
  const own = profile.created_by === me.id;
  if (own && house) {
    await parkHouseProfiles(db, me.id, me.role);
    redirect("/");
  }
  // Promote a finished draft when it is opened to view. Skip this while the edit form is open
  // so a draft such as an unfinished profile can still be edited if the status check fails.
  if (!showForm && own && !house && (profile.status === "draft" || !profile.status)) {
    try {
      const { syncOwnDraftReviewStatus } = await import("@/app/app/profiles/actions");
      const synced = await syncOwnDraftReviewStatus(String(profile.id));
      if (synced?.status) {
        profile = { ...profile, status: synced.status, is_complete: synced.is_complete };
      }
    } catch {
      /* keep the saved draft status and still show the profile */
    }
  }
  const ownerResult = own
    ? { data: { id: me.id, email: me.email, role: me.role }, error: null }
    : await db.from("app_users").select("id, email, role").eq("id", profile.created_by).maybeSingle();
  if (ownerResult.error) notFound();
  const owner = ownerResult.data;
  if (!own && !canEditMemberProfile(me, owner)) notFound();
  const locked = matchingToolsLocked(typeof profile.status === "string" ? profile.status : null);
  // Members keep a read-only view after Marriage fixed / Closed; desk may still open edit.
  if (showForm && locked && own && !house) {
    redirect(`/app/profiles/${profile.id}`);
  }

  const clips = (mediaRows ?? [])
    .filter((m) => m && typeof m.id === "string" && typeof m.storage_path === "string")
    .map((m) => ({ id: String(m.id), kind: String(m.kind ?? ""), storage_path: String(m.storage_path) }));
  const photos = clips.filter((m) => m.kind === "photo");
  const video = clips.find((m) => m.kind === "video") ?? null;
  const audio = clips.find((m) => m.kind === "audio") ?? null;
  const memberCode = typeof profile.member_code === "string" ? profile.member_code : undefined;

  if (showForm) {
    const { ProfileEditScreen } = await import("@/app/app/profiles/profile-edit-screen");
    const section = query.section && isProfileEditTarget(query.section) ? query.section : undefined;
    try {
      return (
        <ProfileEditScreen
          profile={profile}
          me={{ ...me, email: owner?.email ?? me.email }}
          photos={photos}
          video={video}
          audio={audio}
          memberCode={memberCode}
          error={query.error}
          section={section}
          saved={query.saved === "1"}
        />
      );
    } catch (err) {
      console.error("[profile-edit]", err);
      return (
        <PageShell>
          <p className="atelier-alert">This profile could not open for editing just now. Close and try again.</p>
          <a href={`/app/profiles/${profile.id}`} className="btn-3d btn-3d-ivory">
            Back to profile
          </a>
        </PageShell>
      );
    }
  }

  const religionName = nestedName(profile.religions);
  const communityName = nestedName(profile.communities);

  return (
    <PageShell full>
      <ProfilePortrait
        profile={profile}
        memberCode={memberCode}
        religionName={religionName}
        communityName={communityName}
        photos={photos}
        video={video}
        audio={audio}
        initialTab={portraitTabForSection(query.tab) ?? query.tab}
        loginEmail={owner?.email ?? me.email}
        deskReview={house}
        readOnly={locked && own && !house}
      />
    </PageShell>
  );
}
