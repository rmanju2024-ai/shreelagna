import { BackToAccount } from "@/components/back-to-account";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { cookies } from "next/headers";
import { SettingsForm } from "@/app/app/profiles/settings-form";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ScenePicker } from "@/components/scene-picker";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { loadFaithCatalog, loadFormLists } from "@/lib/profile/load-form-lists";
import { canPauseProfile, PROFILE_SETTINGS_COLUMNS, readProfileSettings } from "@/lib/match/profile-settings";
import { loadSettingsProfile } from "@/lib/match/settings-profile";
import { displayFirstName } from "@/lib/profile/options";
import { listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { parseScene, SCENE_COOKIE } from "@/lib/ui/scenes";
import { PageHero } from "@/components/page-hero";
import { redirect } from "next/navigation";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/settings");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const working = await requireWorkingProfile(supabase, me);
  const lockKind = listingLockKind(workingProfileStatus(working));
  const [{ profile, error: loadError }, scene, faith, lists] = await Promise.all([
    loadSettingsProfile(supabase, me.id, working.id),
    cookies().then((jar) => parseScene(jar.get(SCENE_COOKIE)?.value)),
    loadFaithCatalog(),
    loadFormLists(),
  ]);
  if (!profile && !loadError) redirect("/app");

  const listed = working.listed.find((row) => row.id === working.id);
  const profileLabel =
    (listed?.subject_full_name?.trim() ? displayFirstName(listed.subject_full_name) : "this profile") +
    (listed?.member_code ? ` · ${listed.member_code}` : "");

  return (
    <PageShell>
      <BackToAccount />
      <div className="settings-page sx-stage">
        <PageHero kicker="Account" title="Settings" sub="Look, alerts and privacy for the profile in use." motto={false} />
        {error === "save" ? (
          <p className="browse-flash is-warn" role="alert">
            Settings could not be saved. Please try again.
          </p>
        ) : null}
        <ScenePicker initial={scene} />
        {lockKind ? (
          <ListingLockPanel kind={lockKind} surface="settings" />
        ) : profile ? (
          <SettingsForm
            key={profile.id}
            profileId={profile.id}
            profileLabel={profileLabel}
            pauseStatus={canPauseProfile(profile.status) ? profile.status : null}
            values={readProfileSettings(profile)}
            available={PROFILE_SETTINGS_COLUMNS.filter((column) => Object.hasOwn(profile, column))}
            communities={[...new Set(faith.communities.map((row) => row.name).filter(Boolean))]}
            cities={[...new Set(lists.cities.map((city) => city.name).filter(Boolean))]}
          />
        ) : (
          <p className="browse-flash is-warn" role="alert">
            Profile settings could not be loaded. Reload Settings to try again.
          </p>
        )}
      </div>
    </PageShell>
  );
}
