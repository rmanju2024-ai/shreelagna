import Link from "next/link";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { BackToMyProfile } from "@/components/back-to-account";
import { formValuesFromProfile, jsonPlain } from "@/app/app/profiles/profile-form-types";
import { AlbumViewer } from "@/app/app/profiles/album-viewer";
import { IntroductionEditor } from "@/app/app/profiles/introduction-editor";
import { ProfileForm } from "@/app/app/profiles/profile-form";
import { aboutPlainText } from "@/lib/profile/about-html";
import { emptyFormLists } from "@/lib/profile/form-lists";
import { loadFaithCatalog, loadFormLists } from "@/lib/profile/load-form-lists";
import {
  isProfileEditSection,
  portraitTabForSection,
  PROFILE_SECTION_NAV,
  nextEditTab,
  type ProfileEditTarget,
} from "@/lib/profile/sections";
import { btnHero, btnHeroGhost } from "@/lib/ui/classes";
import { watermarkLine } from "@/lib/brand";
import { MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";
import { displayFirstName } from "@/lib/profile/options";
import { shownProfileName } from "@/lib/profile/draft-name";
import { StudioTabRail } from "@/app/app/profiles/profile-studio";
import { studioTabClass, studioTabId } from "@/lib/profile/studio-tabs";

const EDIT_TABS = PROFILE_SECTION_NAV;

export async function ProfileEditScreen({
  profile,
  me,
  photos,
  video,
  audio,
  memberCode,
  error,
  section,
  saved,
  embedded = false,
  staffEdit = false,
  cancelHref: cancelOverride,
  sectionHref,
  nextHref,
}: {
  profile: Record<string, unknown> & { id: string; subject_full_name: string; profile_type: string };
  me: { id: string; email?: string | null; role?: string | null };
  photos: { id: string; kind: string; storage_path: string }[];
  video: { id: string; kind: string; storage_path: string } | null;
  audio: { id: string; kind: string; storage_path: string } | null;
  memberCode?: string;
  error?: string;
  section?: ProfileEditTarget;
  saved?: boolean;
  embedded?: boolean;
  staffEdit?: boolean;
  cancelHref?: string;
  sectionHref?: (section: string) => string;
  nextHref?: string;
}) {
  const aboutText = aboutPlainText(String(profile.about ?? ""));
  const backTab = portraitTabForSection(section);
  const profileId = String(profile.id);
  const cancelHref = cancelOverride ?? `/app/profiles/${profileId}${backTab ? `?tab=${backTab}` : ""}`;
  const tabHref = (tab: string) =>
    sectionHref ? sectionHref(tab) : `/app/profiles/${profileId}?edit=1&section=${tab}`;
  const headingName = shownProfileName(
    typeof profile.subject_full_name === "string" ? profile.subject_full_name : String(profile.subject_full_name ?? ""),
    { email: me.email },
  );
  const albumPhotos = jsonPlain(photos ?? []);
  const watermark = watermarkLine(displayFirstName(headingName));
  const current = section && EDIT_TABS.some((tab) => tab.id === section) ? section : "album";
  const followTab = nextEditTab(current);
  const nextTabHref = followTab ? tabHref(followTab) : undefined;
  const formSection = isProfileEditSection(current) && current !== "about" ? current : undefined;
  const needLists = Boolean(formSection);
  let religions: { id: string; name: string }[] = [];
  let communities: { id: string; name: string; religion_id: string }[] = [];
  let lists = emptyFormLists();
  if (needLists) {
    const loaded = await Promise.all([loadFaithCatalog(), loadFormLists()]);
    religions = loaded[0].religions;
    communities = loaded[0].communities;
    lists = loaded[1];
  }
  const formValues = jsonPlain({
    ...formValuesFromProfile(profile),
    member_code: memberCode,
  });
  const ownerId = typeof profile.created_by === "string" ? profile.created_by : me.id;

  const body = (
    <>
      {embedded || staffEdit || me.role === "service" || me.role === "admin" ? null : (
        <BackToMyProfile href={cancelHref} />
      )}
      <div className="page-head-panel atelier">
        <p className="atelier-kicker">
          {staffEdit ? "Desk edit" : "Edit profile"}
          {memberCode ? ` · ${memberCode}` : ""}
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-british)] text-4xl">{headingName}</h1>
        {saved ? (
          <p className="atelier-ok">
            Saved.
          </p>
        ) : null}
      </div>
      <div id="album" className="profile-studio mt-8">
        <StudioTabRail
          label="Edit profile sections"
          activeId={studioTabId(current)}
          caption={`${EDIT_TABS.findIndex((tab) => tab.id === current) + 1} of ${EDIT_TABS.length} · ${EDIT_TABS.find((tab) => tab.id === current)?.short ?? ""}`}
        >
          {EDIT_TABS.map((tab, index) => (
            <Link
              key={tab.id}
              href={tabHref(tab.id)}
              replace
              role="tab"
              id={studioTabId(tab.id)}
              data-tab-id={studioTabId(tab.id)}
              className={studioTabClass(current === tab.id)}
              data-tab={tab.id}
              aria-selected={current === tab.id}
              aria-current={current === tab.id ? "page" : undefined}
            >
              <span className="sx-tab-glow" aria-hidden />
              <span className="sx-tab-copy">
                <b>{tab.short}</b>
                {tab.label !== tab.short ? <span className="sx-tab-hint">{tab.label}</span> : null}
              </span>
              <em>{index + 1}</em>
            </Link>
          ))}
        </StudioTabRail>

        {current === "album" ? (
          <section className="form-3d-panel">
            <p className="form-3d-kicker">Photos</p>
            <h2 className="form-3d-title">
              Album
              <span className="field-star" aria-hidden>
                *
              </span>
            </h2>
            <div className="gold-ornament" />
            <p className="atelier-lede">
              Up to {MAX_PHOTOS_PER_PROFILE} photos. First slot is the main face photo. A photo saves as soon as you pick it.
            </p>
            <div className="mt-4">
              <AlbumViewer
                photos={albumPhotos}
                profileId={profileId}
                userId={ownerId}
                editable
                framed
                watermark={watermark}
              />
            </div>
            <div className="form-3d-actions mt-6">
              <Link href={cancelHref} replace className={`${btnHeroGhost} form-3d-cancel`}>
                Exit
              </Link>
              {nextTabHref ? (
                <Link href={nextTabHref} replace className={`${btnHero} form-3d-save`}>
                  Next
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        {current === "about" ? (
          <IntroductionEditor
            profileId={profileId}
            userId={ownerId}
            memberCode={memberCode}
            creatorRelationship={typeof profile.creator_relationship === "string" ? profile.creator_relationship : undefined}
            about={aboutText}
            introShown={typeof profile.intro_shown === "string" ? profile.intro_shown : null}
            video={video}
            audio={audio}
            self={profile.creator_relationship === "self"}
            cancelHref={cancelHref}
            nextTabHref={nextTabHref}
            watermark={watermark}
          />
        ) : null}

        {formSection ? (
          <ProfileForm
            error={error}
            mode="edit"
            section={formSection}
            cancelHref={cancelHref}
            nextHref={nextHref}
            nextTabHref={nextTabHref}
            omitAbout
            allowMobileOtp={profile.created_by === me.id}
            values={formValues}
            loginEmail={me.email ?? undefined}
            religions={jsonPlain(religions)}
            communities={jsonPlain(communities)}
            lists={jsonPlain(lists)}
            hasVideo={Boolean(video)}
            hasAudio={Boolean(audio)}
            saved={saved}
          />
        ) : null}
      </div>
    </>
  );

  if (embedded) return <div className="desk-staff-edit">{body}</div>;
  return <PageShell>{body}</PageShell>;
}
