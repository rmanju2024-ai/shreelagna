import { BackToAccount } from "@/components/back-to-account";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { canAddProfile } from "@/lib/profile/caps";
import { isAdminRole, isStaffRole } from "@/lib/desk/access";
import { parkHouseProfiles } from "@/lib/profile/house-account";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { loadFaithCatalog, loadFormLists } from "@/lib/profile/load-form-lists";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/server";
import { FirstProfileGate, firstProfileFrom } from "@/components/home/first-profile-gate";
import {
  defaultProfileName,
  googleAccountName,
  isStarterProfileName,
  pickReusableCreateDraft,
  shownProfileName,
} from "@/lib/profile/draft-name";
import { PinDraftUrl } from "../pin-draft-url";
import { ProfileForm } from "../profile-form";
import type { ProfileFormValues } from "../profile-form-types";

export default async function NewProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string; draft?: string; step?: string; saved?: string }>;
}) {
  const { error, from, draft, step, saved } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/profiles/new");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const house = isStaffRole(me.role);
  const listedPromise = listOwnProfiles(supabase, me.id);
  const catalogsPromise = Promise.all([loadFaithCatalog(), loadFormLists()]);
  if (house) await parkHouseProfiles(supabase, me.id, me.role);
  const listed = await listedPromise;
  const loginName = defaultProfileName({
    email: me.email ?? user.email,
    displayName: me.display_name,
    googleName: googleAccountName(user.user_metadata),
  });
  // Opening /app/profiles/new must not insert a listing. Home "Add another" (and Next
  // prefetch) used to call ensureCreateDraft here, so a deleted profile came back as a
  // new draft after a short delay. A row is created only when the member taps Add main photo.
  let draftId = draft ?? "";
  const draftStartError = "";
  if (!house && !draftId) {
    draftId = pickReusableCreateDraft(listed, loginName)?.id ?? "";
  }
  if (!draftId && !canAddProfile(listed.length)) {
    redirect(listed[0]?.id ? `/app/profiles/${listed[0].id}` : "/");
  }
  const draftPromise = draftId
    ? (createServiceClient() ?? supabase).from("profiles").select("*").eq("id", draftId).eq("created_by", me.id).maybeSingle()
    : Promise.resolve({ data: null });
  const photosPromise = draftId
    ? supabase
        .from("media")
        .select("id, storage_path")
        .eq("profile_id", draftId)
        .eq("kind", "photo")
        .order("created_at")
    : Promise.resolve({ data: [] as { id: string; storage_path: string }[] });
  const introsPromise = draftId
    ? supabase
        .from("media")
        .select("id, kind, storage_path")
        .eq("profile_id", draftId)
        .in("kind", ["video", "audio"])
    : Promise.resolve({ data: [] as { id: string; kind: string; storage_path: string }[] });
  const [[{ religions, communities }, lists], draftResult, photosResult, introsResult] = await Promise.all([
    catalogsPromise,
    draftPromise,
    photosPromise,
    introsPromise,
  ]);
  const draftValues = (draftResult.data as Record<string, unknown> | null) ?? undefined;
  const photos = (photosResult.data ?? []).map((row) => ({
    id: String(row.id),
    storage_path: String(row.storage_path),
  }));
  const introClips = (introsResult.data ?? []).map((row) => ({
    id: String(row.id),
    kind: String(row.kind),
    storage_path: String(row.storage_path),
  }));
  const draftVideo = introClips.find((row) => row.kind === "video") ?? null;
  const draftAudio = introClips.find((row) => row.kind === "audio") ?? null;
  const loginHint = {
    email: me.email ?? user.email ?? "",
    displayName: me.display_name,
    googleName: googleAccountName(user.user_metadata),
  };
  const draftName = shownProfileName(
    typeof draftValues?.subject_full_name === "string" ? draftValues.subject_full_name : "",
    loginHint,
  );

  return (
    <PageShell>
      {house ? null : <BackToAccount />}
      {house ? (
        <section className="house-hold" aria-label="Desk logins do not create a profile">
          <p className="house-hold-kicker">{isAdminRole(me.role) ? "Admin" : "Staff"}</p>
          <h2>{isAdminRole(me.role) ? "Admin login" : "Staff login"}</h2>
          <p>No profile on this Google account.</p>
        </section>
      ) : (
        <>
          {draftId ? <PinDraftUrl draftId={draftId} /> : null}
          {listed.length === 0 ? <FirstProfileGate from={firstProfileFrom(from)} /> : null}
          <div className="page-head-panel atelier">
            <p className="atelier-kicker">
              {draftId ? "Continue profile" : "Create profile"}
              {typeof draftValues?.member_code === "string" && draftValues.member_code
                ? ` · ${draftValues.member_code}`
                : ""}
            </p>
            <h1 className="mt-2 font-[family-name:var(--font-british)] text-4xl">{draftName}</h1>
            {isStarterProfileName(
              typeof draftValues?.subject_full_name === "string" ? draftValues.subject_full_name : "",
            ) ? (
              <p className="atelier-lede">
                Name is taken from your sign-in. You can change it on Personal.
              </p>
            ) : null}
            {saved ? (
              <p className="atelier-ok">Saved. You can leave and come back.</p>
            ) : null}
            {draftStartError ? (
              <p className="atelier-alert">{draftStartError}</p>
            ) : null}
          </div>
          <div className="profile-studio mt-8">
            <ProfileForm
              key={`${draftId || "new"}-${step ?? "1"}`}
              error={error}
              values={draftValues as ProfileFormValues | undefined}
              startStep={Number(step) || 1}
              loginEmail={me.email ?? user.email ?? ""}
              cancelHref="/"
              religions={religions ?? []}
              communities={communities ?? []}
              lists={lists}
              another={listed.length > 0}
              userId={me.id}
              photos={photos}
              video={draftVideo}
              audio={draftAudio}
              hasVideo={Boolean(draftVideo)}
              hasAudio={Boolean(draftAudio)}
            />
          </div>
        </>
      )}
    </PageShell>
  );
}
