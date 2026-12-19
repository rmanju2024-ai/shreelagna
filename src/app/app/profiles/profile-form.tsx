"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ensureCreateDraft, saveProfile } from "@/app/app/profiles/actions";
import { AlbumPickControl, AlbumViewer, saveAlbumPhotos } from "@/app/app/profiles/album-viewer";
import { MediaBusy } from "@/components/media-busy";
import { IntroductionPath, type IntroGate } from "@/app/app/profiles/introduction-path";
import { watermarkLine } from "@/lib/brand";
import { MAX_PHOTOS_PER_PROFILE } from "@/lib/profile/caps";
import { BirthDatePicker, BirthTimePicker } from "@/app/app/profiles/birth-date-picker";
import {
  creatorRolesForForm,
  displayFirstName,
  HOPE_ANY,
  isIndiaNative,
  LIVING_ARRANGEMENTS,
  PROFILE_FORM_DEFAULTS,
  PARENT_PROFESSIONS,
  SETTLE_ABROAD,
  DONT_KNOW,
  NOT_APPLICABLE,
  choiceLabel,
  maritalAsksChildren,
} from "@/lib/profile/options";
import { GOTRA_OTHER } from "@/lib/profile/gotras";
import { citiesForState, emptyFormLists, pickListed, sortLabels, type FormLists } from "@/lib/profile/form-lists";
import { asStringList, hopeValues, languagesKnown } from "@/lib/profile/multi-values";
import { parseParentTags } from "@/lib/profile/parent-line";
import { FieldHelp } from "@/app/app/profiles/field-help";
import { HopePicker } from "@/app/app/profiles/hope-picker";
import Link from "next/link";
import { Select3d } from "@/components/select3d";
import { btnHero, btnHeroGhost, inputClass } from "@/lib/ui/classes";
import {
  clampWizardStep,
  nextEditTab,
  PROFILE_CREATE_STEPS,
  PROFILE_WIZARD_STEP_COUNT,
  type ProfileEditSection,
} from "@/lib/profile/sections";
import { AboutEditor } from "@/app/app/profiles/about-editor";
import { MobileOtpField } from "@/app/app/profiles/mobile-otp-field";
import { FAMILY_NOTE_MAX } from "@/lib/profile/about-html";
import { requiredControlsReady } from "@/lib/profile/step-gate";
import { indiaMobileMessage } from "@/lib/notify/phone";
import { shownProfileName, surnameFromFullName } from "@/lib/profile/draft-name";

import type { ProfileFormValues } from "@/app/app/profiles/profile-form-types";
import { Field, PlaceBlock, SaveButton, SiblingCounts, WizardStepBar } from "@/app/app/profiles/profile-form-parts";
import { StudioTabRail, studioTabClass, studioTabId, useStudioTab } from "@/app/app/profiles/profile-studio";

export type { ProfileFormValues };

const WIZARD_STEPS = PROFILE_CREATE_STEPS;

const PARENT_PROFESSION_OPTIONS = PARENT_PROFESSIONS.map((item) => ({
  value: item,
  label: choiceLabel(item),
}));

/** Create and edit show the same fields — no collapsed optional pouches on create only. */
function OptionalSetupDetails({ children }: { wizard?: boolean; label?: string; children: ReactNode }) {
  return children;
}

export function ProfileForm({
  values,
  religions,
  communities,
  lists,
  error,
  mode = "create",
  section,
  loginEmail,
  cancelHref,
  nextHref,
  nextTabHref,
  omitAbout = false,
  allowMobileOtp = true,
  another = false,
  startStep = 1,
  userId,
  photos = [],
  video = null,
  audio = null,
  hasVideo = false,
  hasAudio = false,
  saved = false,
}: {
  values?: ProfileFormValues;
  religions: { id: string; name: string }[];
  communities: { id: string; name: string; religion_id: string }[];
  lists: FormLists;
  error?: string;
  mode?: "create" | "edit";
  section?: ProfileEditSection;
  loginEmail?: string;
  hasVideo?: boolean;
  hasAudio?: boolean;
  video?: { id: string; kind: string; storage_path: string } | null;
  audio?: { id: string; kind: string; storage_path: string } | null;
  cancelHref?: string;
  nextHref?: string;
  /** Edit mode: link to the following tab, so a member can move on without using the tab bar. */
  nextTabHref?: string;
  omitAbout?: boolean;
  allowMobileOtp?: boolean;
  another?: boolean;
  startStep?: number;
  userId?: string;
  photos?: { id: string; storage_path: string }[];
  /** After a successful section save redirect (`saved=1`), clear dirty so Done leaves. */
  saved?: boolean;
}) {
  const d = PROFILE_FORM_DEFAULTS;
  const filledLists = emptyFormLists();
  for (const key of Object.keys(filledLists) as (keyof FormLists)[]) {
    const value = lists?.[key];
    if (value != null) (filledLists[key] as FormLists[typeof key]) = value;
  }
  lists = filledLists;
  religions = religions ?? [];
  communities = communities ?? [];
  const roles = creatorRolesForForm(values?.creator_relationship);
  const type = values?.profile_type;
  const [profileKind, setProfileKind] = useState<"vadhu" | "vara">(type === "vara" ? "vara" : "vadhu");
  const loginName = shownProfileName(values?.subject_full_name, { email: loginEmail });
  const nameDefault = loginName;
  const surnameDefault =
    values?.surname && values.surname !== "—"
      ? values.surname
      : surnameFromFullName(nameDefault);
  const [who, setWho] = useState(values?.creator_relationship ?? "self");
  const [poster, setPoster] = useState(who === "self" ? "self" : "family");
  const familyRoles = roles.filter((r) => r.value !== "self");
  const [maritalStatus, setMaritalStatus] = useState(values?.marital_status ?? "");
  const [childrenCount, setChildrenCount] = useState(
    values?.children_count != null ? String(values.children_count) : "0",
  );
  const [nativeCountry, setNativeCountry] = useState(
    pickListed(lists.countries, values?.native_country ?? "India"),
  );
  const defaultNativeState =
    values?.native_state && (lists.states ?? []).includes(values.native_state) ? values.native_state : "";
  const [nativeState, setNativeState] = useState(defaultNativeState);
  const [nativeCity, setNativeCity] = useState(() => {
    const cities = citiesForState(lists, defaultNativeState);
    const preferred = values?.native_city ?? "";
    return preferred && cities.includes(preferred) ? preferred : "";
  });
  const [currentCountry, setCurrentCountry] = useState(
    pickListed(lists.countries, values?.current_country ?? values?.native_country ?? "India"),
  );
  const defaultCurrentState =
    values?.current_state && (lists.states ?? []).includes(values.current_state) ? values.current_state : "";
  const [currentState, setCurrentState] = useState(defaultCurrentState);
  const [currentCity, setCurrentCity] = useState(() => {
    const cities = citiesForState(lists, defaultCurrentState);
    const preferred = values?.current_city ?? "";
    return preferred && cities.includes(preferred) ? preferred : "";
  });
  const [samePlace, setSamePlace] = useState(() => {
    if (!values) return true;
    const nCountry = values.native_country || "India";
    const cCountry = values.current_country || nCountry;
    const nState = values.native_state || "";
    const cState = values.current_state || nState;
    const nCity = values.native_city || values.current_city || "";
    const cCity = values.current_city || nCity;
    return nCountry === cCountry && nState === cState && nCity === cCity;
  });
  const nativePlaceLine = [nativeCity, nativeState, nativeCountry].map((part) => part.trim()).filter(Boolean).join(", ");
  const [grewUpSame, setGrewUpSame] = useState(() => {
    const stored = String(values?.grew_up_in ?? "").trim();
    if (!stored) return true;
    return stored.toLowerCase() === nativePlaceLine.toLowerCase();
  });
  const initialPrefCountries = hopeValues(values, "pref_countries", "pref_country");
  const [prefCountries, setPrefCountries] = useState(
    initialPrefCountries.length ? initialPrefCountries : [HOPE_ANY.country],
  );
  const indiaPlace =
    prefCountries.length === 0 ||
    prefCountries.includes(HOPE_ANY.country) ||
    prefCountries.includes("India");
  const initialPrefStates = hopeValues(values, "pref_states", "pref_state");
  const [prefStates, setPrefStates] = useState(
    initialPrefStates.length ? initialPrefStates : [HOPE_ANY.state],
  );
  const anyPrefState = prefStates.includes(HOPE_ANY.state) || prefStates.length === 0;
  const prefCityOptions = anyPrefState
    ? []
    : [...new Set((lists.cities ?? []).filter((c) => prefStates.includes(c.state)).map((c) => c.name))];
  const faiths = [...religions]
    .filter((row) => row?.id && row.name)
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "en", { sensitivity: "base" }));
  const [religionId, setReligionId] = useState(values?.religion_id ?? "");
  const communityChoices = communities.filter((c) => c.religion_id === religionId && c.name);
  const casteNames = sortLabels([...new Set(communities.map((c) => c.name).filter(Boolean))]);
  const self = who === "self";
  const aboutDefault = values?.about ?? "";
  const studio = useStudioTab();
  const studioSection =
    studio && studio.tab !== "album" && studio.tab !== "about"
      ? (studio.tab as ProfileEditSection)
      : undefined;
  const activeSection = studioSection ?? section;
  const show = (id: ProfileEditSection) =>
    (!omitAbout || id !== "about") && (!activeSection || activeSection === id);
  const wizard = mode === "create" && !section && !studio;
  const paged = wizard;
  const needsFamilyConsent = wizard && !values?.id && !self;
  const lastWizardStep = PROFILE_WIZARD_STEP_COUNT;
  const birthMinYears = profileKind === "vara" ? 21 : 18;
  const birthDate = (
    <Field label="Date of birth" required className="form-span-all">
      <BirthDatePicker
        name="date_of_birth"
        defaultValue={values?.date_of_birth ?? ""}
        minYears={birthMinYears}
      />
    </Field>
  );
  const [wizardStep, setWizardStep] = useState(clampWizardStep(startStep));
  const formRef = useRef<HTMLFormElement>(null);
  const [stepReady, setStepReady] = useState(false);
  const [stepOptional, setStepOptional] = useState(false);
  const [stepReason, setStepReason] = useState<string | null>(null);
  const stepGateSnap = useRef("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [albumCount, setAlbumCount] = useState(photos.length);
  const [introGate, setIntroGate] = useState<IntroGate>({
    confirmed: false,
    ready: false,
    reason: "Choose one or two ways to introduce, then confirm.",
  });
  const onIntroGate = useCallback((next: IntroGate) => setIntroGate(next), []);
  useEffect(() => {
    setAlbumCount(photos.length);
  }, [photos]);
  const [editDirty, setEditDirty] = useState(false);
  useEffect(() => {
    setWizardStep(clampWizardStep(startStep));
  }, [startStep]);
  useEffect(() => {
    setEditDirty(false);
  }, [activeSection, values?.id, saved]);
  const page = wizardStep;
  const panelClass = (step: number) =>
    `form-3d-panel${paged ? ` wizard-panel${page === step ? " is-current" : ""}` : ""}`;

  function moveWizard(next: number) {
    setWizardStep(clampWizardStep(next));
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function readStepGate() {
    const form = formRef.current;
    if (!form) return;
    const scopes = wizard
      ? [...form.querySelectorAll<HTMLElement>(".wizard-panel.is-current")]
      : [form];
    if (scopes.length === 0) {
      setStepOptional(true);
      setStepReady(true);
      setStepReason(null);
      return;
    }
    const merged = requiredControlsReady(scopes[0]);
    for (const scope of scopes.slice(1)) {
      const next = requiredControlsReady(scope);
      merged.optional = merged.optional && next.optional;
      merged.ready = merged.ready && next.ready;
      if (!merged.reason && next.reason) merged.reason = next.reason;
    }
    if (wizard && wizardStep === 3) {
      merged.optional = false;
      merged.ready = introGate.ready;
      merged.reason = introGate.ready ? null : introGate.reason;
    }
    const snap = `${merged.optional}|${merged.ready}|${merged.reason ?? ""}`;
    if (stepGateSnap.current === snap) return;
    stepGateSnap.current = snap;
    setStepOptional(merged.optional);
    setStepReady(merged.ready);
    setStepReason(merged.ready ? null : merged.reason);
  }

  useLayoutEffect(() => {
    // Day/month/year, city, religion and other * fields live in child state.
    // Re-read after every paint so Next is not stuck on a field that is already filled.
    readStepGate();
  });

  async function pickMainPhoto(files: FileList | null) {
    if (photoBusy || !files?.length) return;
    if (!userId) {
      setPhotoError("This photo could not be saved. Open create profile again and try once more.");
      return;
    }
    setPhotoBusy(true);
    setPhotoError(null);
    const result = await ensureCreateDraft();
    if (!result.ok) {
      setPhotoError(result.error);
      setPhotoBusy(false);
      return;
    }
    const saved = await saveAlbumPhotos({
      userId,
      profileId: result.id,
      files,
      watermark: watermarkLine(displayFirstName(nameDefault)),
    });
    if (saved.error && saved.photos.length === 0) {
      setPhotoError(saved.error);
      setPhotoBusy(false);
      window.history.replaceState(null, "", `/app/profiles/new?draft=${result.id}&step=1`);
      return;
    }
    if (saved.error) setPhotoError(saved.error);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full page load is intended here
    window.location.assign(`/app/profiles/new?draft=${result.id}&step=1`);
  }

  function markEditDirty() {
    if (mode === "edit" && !editDirty) setEditDirty(true);
  }

  return (
    <form
      ref={formRef}
      action={saveProfile}
      className={`form-3d atelier${paged ? " is-wizard" : ""}`}
      autoComplete="off"
      noValidate
      onInput={() => {
        markEditDirty();
        readStepGate();
      }}
      onChange={() => {
        markEditDirty();
        readStepGate();
      }}
      onSubmit={(event) => {
        if (mode === "edit" && !editDirty) {
          event.preventDefault();
          return;
        }
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const keepingDraft = submitter?.value === "draft" || submitter?.value === "step";
        const mobile = event.currentTarget.querySelector<HTMLInputElement>('input[name="subject_mobile"]');
        if (mobile) {
          const mobileError = indiaMobileMessage(mobile.value, {
            required: Boolean(mobile.required) && !keepingDraft,
          });
          if (mobileError) {
            event.preventDefault();
            window.alert(mobileError);
            const targetStep = Number(mobile.closest<HTMLElement>(".wizard-panel")?.dataset.step ?? wizardStep);
            setWizardStep(targetStep);
            window.setTimeout(() => {
              mobile.focus({ preventScroll: true });
              mobile.scrollIntoView({ block: "center", behavior: "smooth" });
            });
            return;
          }
        }
        if (!paged) return;
        const invalid = keepingDraft
          ? event.currentTarget.querySelector<HTMLElement>('[name="family_consent"]:invalid')
          : event.currentTarget.querySelector<HTMLElement>(":invalid");
        if (!invalid) return;
        event.preventDefault();
        const targetStep = Number(invalid.closest<HTMLElement>(".wizard-panel")?.dataset.step ?? 1);
        const disclosure = invalid.closest("details");
        if (disclosure) disclosure.open = true;
        setWizardStep(targetStep);
        window.setTimeout(() => {
          invalid.focus({ preventScroll: true });
          invalid.scrollIntoView({ block: "center", behavior: "smooth" });
          if ("reportValidity" in invalid) (invalid as HTMLInputElement).reportValidity();
        });
      }}
    >
      {values?.id ? <input type="hidden" name="id" value={values.id} /> : null}
      {wizard ? <input type="hidden" name="wizard_step" value={wizardStep} /> : null}
      {nextHref ? <input type="hidden" name="next" value={nextHref} /> : null}
      {values?.member_code ? <input type="hidden" name="member_code" value={values.member_code} /> : null}
      {activeSection ? <input type="hidden" name="section" value={activeSection} /> : null}
      {mode === "edit" && nextTabHref && activeSection && nextEditTab(activeSection) ? (
        <input type="hidden" name="next_section" value={nextEditTab(activeSection) ?? ""} />
      ) : null}
      {values?.member_code ? (
        <p className="atelier-seal">
          Profile <strong>{values.member_code}</strong>
        </p>
      ) : null}
      {error && !/family within 600/i.test(error) ? (
        <p className="atelier-alert">
          {error}
        </p>
      ) : null}

      {mode === "edit" ? <input type="hidden" name="creator_relationship" value={who} /> : null}

      {wizard ? (
        <div className="profile-wizard">
          <StudioTabRail
            label="Create profile sections"
            activeId={studioTabId(WIZARD_STEPS[wizardStep - 1]?.navId ?? "album")}
            caption={`${wizardStep} of ${WIZARD_STEPS.length} · ${WIZARD_STEPS[wizardStep - 1]?.short ?? ""}`}
          >
            {WIZARD_STEPS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                id={studioTabId(item.navId)}
                data-tab-id={studioTabId(item.navId)}
                className={studioTabClass(wizardStep === item.id, wizardStep > item.id)}
                data-tab={item.navId}
                aria-selected={wizardStep === item.id}
                aria-current={wizardStep === item.id ? "step" : undefined}
                disabled={item.id > wizardStep}
                onClick={() => moveWizard(item.id)}
              >
                <span className="sx-tab-glow" aria-hidden />
                <span className="sx-tab-copy">
                  <b>{item.short}</b>
                  {item.title !== item.short ? <span className="sx-tab-hint">{item.title}</span> : null}
                </span>
                <em>{wizardStep > item.id ? "✓" : item.id}</em>
              </button>
            ))}
          </StudioTabRail>
          <p className="profile-wizard-guide">
            Fields marked <strong>*</strong> are mandatory.
          </p>
        </div>
      ) : null}

      {wizard ? (
      <section className={panelClass(1)} data-step="1">
        <p className="form-3d-kicker">Photos</p>
        <h2 className="form-3d-title">
          Album
          <span className="field-star" aria-hidden>
            *
          </span>
        </h2>
        <div className="gold-ornament" />
        <p className="atelier-lede">
          Up to {MAX_PHOTOS_PER_PROFILE} photos. A face photo is required before the next page.
        </p>
        {values?.id && userId ? (
          <div className="mt-4">
            <AlbumViewer
              photos={photos}
              profileId={values.id}
              userId={userId}
              editable
              framed
              watermark={watermarkLine(displayFirstName(values.subject_full_name ?? ""))}
              onPhotosChange={(rows) => setAlbumCount(rows.length)}
            />
          </div>
        ) : (
          <div className="album-slots mt-4" role="list" aria-label="Photo album">
            <MediaBusy label={photoBusy ? "Saving your photo…" : null} />
            {Array.from({ length: MAX_PHOTOS_PER_PROFILE }, (_, slot) => (
              <div key={slot} className={`album-slot${slot > 0 ? " is-wait" : ""}`} role="listitem">
                {slot === 0 ? (
                  <AlbumPickControl
                    className="album-stage album-empty album-add album-slot-stage"
                    disabled={photoBusy}
                    title={photoBusy ? "Saving…" : "Add main photo"}
                    hint={photoBusy ? "Please wait" : "Tap to choose from the phone"}
                    onFiles={(files) => void pickMainPhoto(files)}
                  />
                ) : (
                  <button type="button" className="album-stage album-empty album-add album-slot-stage" disabled>
                    <p>Extra photo</p>
                    <span>Unlocks after the main photo</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {photoError ? (
          <p className="atelier-alert">
            {photoError}
          </p>
        ) : null}
        <div className="form-3d-actions mt-6">
          {cancelHref ? (
            <Link href={cancelHref} replace className={`${btnHeroGhost} form-3d-cancel`}>
              Cancel
            </Link>
          ) : null}
          {albumCount > 0 ? (
            <button type="button" className={`${btnHero} form-3d-save`} onClick={() => moveWizard(2)}>
              Next
            </button>
          ) : (
            <button type="button" className={`${btnHeroGhost} form-3d-save`} disabled>
              Add a photo to continue
            </button>
          )}
        </div>
      </section>
      ) : null}

      {mode !== "edit" ? (
      <section className={panelClass(2)} data-step="2">
        <p className="form-3d-kicker">Personal</p>
        <h2 className="form-3d-title">
          {another ? "Who is this next profile for?" : "Who is creating this profile?"}
        </h2>
        <div className="gold-ornament" />
        <p className="atelier-lede">
          {another
            ? "This is a new bride or groom on the same login. It does not replace the profile you already have. Pick bride or groom clearly, and use a different confirmed mobile."
            : "Self means the bride or groom is writing. Family means a parent, sister, brother, or guardian is writing on their behalf."}
        </p>
        <div className="choice-3d-grid mt-6">
          <label className="choice-3d choice-3d-wide">
            <input
              type="radio"
              name="poster_kind"
              checked={poster === "self"}
              onChange={() => {
                setPoster("self");
                setWho("self");
              }}
            />
            <strong>Self</strong>
            <em>I am the bride or groom</em>
          </label>
          <label className="choice-3d choice-3d-wide">
            <input
              type="radio"
              name="poster_kind"
              checked={poster === "family"}
              onChange={() => {
                setPoster("family");
                setWho((cur) => (cur === "self" ? "parent" : cur));
              }}
            />
            <strong>Family</strong>
            <em>Posted by parent, sister, brother, or guardian</em>
          </label>
        </div>
        {poster === "self" ? <input type="hidden" name="creator_relationship" value="self" /> : null}
        {poster === "family" ? (
          <div className="choice-3d-grid mt-5">
            {familyRoles.map((r) => (
              <label key={r.value} className="choice-3d">
                <input
                  type="radio"
                  name="creator_relationship"
                  value={r.value}
                  required
                  checked={who === r.value}
                  onChange={() => setWho(r.value)}
                />
                <strong>{r.label}</strong>
                <em>{r.hint}</em>
              </label>
            ))}
          </div>
        ) : null}
        {needsFamilyConsent ? (
          <label className="atelier-consent">
            <input className="mt-0.5 size-4 shrink-0" type="checkbox" name="family_consent" value="confirmed" required />
            <span>I have the adult bride or groom’s permission to share their details and manage this profile on their behalf.</span>
          </label>
        ) : null}
      </section>
      ) : null}

      {show("personal") ? (
      <section className={panelClass(2)} data-step="2">
        <p className="form-3d-kicker">Personal</p>
        <h2 className="form-3d-title">{self ? "Your details" : "Bride or groom"}</h2>
        <div className="gold-ornament" />
        {mode === "edit" && (type === "vadhu" || type === "vara") ? (
          <>
            <input type="hidden" name="profile_type" value={type} />
            <div className="choice-3d-grid">
              <div className="choice-3d choice-3d-wide is-locked">
                <strong>{type === "vara" ? "Groom" : "Bride"}</strong>
                <em>Chosen at registration and cannot be changed</em>
              </div>
            </div>
          </>
        ) : (
        <div className="choice-3d-grid">
          <label className="choice-3d choice-3d-wide">
            <input
              type="radio"
              name="profile_type"
              value="vadhu"
              required
              defaultChecked={type !== "vara"}
              onChange={() => setProfileKind("vadhu")}
            />
            <strong>Bride</strong>
            <em>{self ? "I am the bride" : "A bride’s profile"}</em>
          </label>
          <label className="choice-3d choice-3d-wide">
            <input
              type="radio"
              name="profile_type"
              value="vara"
              required
              defaultChecked={type === "vara"}
              onChange={() => setProfileKind("vara")}
            />
            <strong>Groom</strong>
            <em>{self ? "I am the groom" : "A groom’s profile"}</em>
          </label>
        </div>
        )}
        <div className="form-fields is-dense mt-4">
          {birthDate}
          <Field
            label={self ? "Your full name" : "Their full name"}
            required
            className="form-span-all"
            help="Taken from your sign-in. You can change it."
          >
            <input
              name="subject_full_name"
              required
              minLength={2}
              maxLength={120}
              defaultValue={nameDefault}
              className={inputClass}
            />
          </Field>
          <Field label="Gharane / Surname" required>
            <input
              name="surname"
              required
              minLength={1}
              maxLength={80}
              placeholder="Family name or gharane"
              defaultValue={surnameDefault}
              className={inputClass}
            />
          </Field>
          <Field label="Blood group">
            <Select3d name="blood_group" defaultValue={values?.blood_group ?? ""} className={inputClass}>
              <option value="">Not mentioned</option>
              {lists.bloodGroups.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Height (cm)" required>
            <Select3d
              name="height_cm"
              required
              defaultValue={values?.height_cm ? String(values.height_cm) : ""}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.heights.map((h) => (
                <option key={h} value={h}>
                  {h} cm
                </option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Mother tongue"
            required
            help="The language spoken at home. Other languages go in the next box."
          >
            <Select3d
              name="mother_tongue"
              required
              defaultValue={values?.mother_tongue ?? ""}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.tongues.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select3d>
          </Field>
          <HopePicker
            className="form-span-all"
            label="Languages known"
            help="Other languages you can speak or read."
            name="known_languages"
            options={lists.tongues}
            selected={languagesKnown(values)}
          />
          <Field label="Marital status" required>
            <Select3d
              name="marital_status"
              required
              value={maritalStatus}
              onChange={(event) => setMaritalStatus(event.target.value)}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.marital.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select3d>
          </Field>
          {maritalAsksChildren(maritalStatus) ? (
            <Field
              label="Children"
              required
              help="How many children from the earlier marriage. Enter 0 if none."
            >
              <Select3d
                name="children_count"
                required
                value={childrenCount}
                onChange={(event) => setChildrenCount(event.target.value)}
                className={inputClass}
              >
                {Array.from({ length: 16 }, (_, count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </Select3d>
            </Field>
          ) : (
            <input type="hidden" name="children_count" value="" />
          )}
          <Field
            label="Mobile"
            required
            help="We send a WhatsApp code. No SMS."
          >
            <MobileOtpField
              profileId={allowMobileOtp ? values?.id : undefined}
              defaultMobile={values?.subject_mobile ?? ""}
              verified={Boolean(values?.phone_otp_verified_at)}
              staffView={!allowMobileOtp}
            />
          </Field>
          <Field
            label="Email ID"
            help="This is the Google account you signed in with. It cannot be changed here."
          >
            <input
              type="email"
              readOnly
              tabIndex={-1}
              aria-readonly="true"
              value={loginEmail ?? ""}
              className={`${inputClass} field-locked`}
            />
          </Field>
        </div>
      </section>
      ) : null}

      {show("personal") ? (
      <section className={panelClass(2)} data-step="2">
        <p className="form-3d-kicker">Personal</p>
        <h2 className="form-3d-title">Native place and residence</h2>
        <div className="gold-ornament" />
        <div className="form-fields mt-4">
          <div className="form-span-all form-fields">
            <PlaceBlock
              title="Native place"
              countryName="native_country"
              stateName="native_state"
              cityName="native_city"
              country={nativeCountry}
              state={nativeState}
              city={nativeCity}
              lists={lists}
              onCountry={setNativeCountry}
              onState={setNativeState}
              onCity={setNativeCity}
              cityRequired={isIndiaNative(nativeCountry)}
              cityLabel="Native city"
              cityHelp="The hometown city. For India this is required before Next."
            />
            <label className="place-same form-span-all">
              <input
                type="checkbox"
                checked={samePlace}
                onChange={(e) => {
                  const on = e.target.checked;
                  setSamePlace(on);
                  if (!on) {
                    setCurrentCountry(nativeCountry);
                    setCurrentState(nativeState);
                    setCurrentCity(nativeCity);
                  }
                }}
              />
              Native place is the same as current residence
            </label>
            {samePlace ? (
              <div className="place-block form-span-all">
                <p className="place-block-title">Current residence</p>
                <p className="form-span-all atelier-lede is-tight">
                  Matches native place.
                </p>
                <input type="hidden" name="current_country" value={nativeCountry} />
                {isIndiaNative(nativeCountry) ? (
                  <>
                    <input type="hidden" name="current_state" value={nativeState} />
                    <input type="hidden" name="current_city" value={nativeCity} />
                  </>
                ) : null}
              </div>
            ) : (
              <PlaceBlock
                title="Current residence"
                countryName="current_country"
                stateName="current_state"
                cityName="current_city"
                country={currentCountry}
                state={currentState}
                city={currentCity}
                lists={lists}
                onCountry={setCurrentCountry}
                onState={setCurrentState}
                onCity={setCurrentCity}
                cityRequired={isIndiaNative(currentCountry)}
                cityLabel="City of residence"
                cityHelp="Where they live now. For India this is required if it is not the native city."
              />
            )}
          </div>
          <label className="place-same form-span-all">
            <input
              type="checkbox"
              checked={grewUpSame}
              onChange={(e) => setGrewUpSame(e.target.checked)}
            />
            Grew up in the native city
          </label>
          {grewUpSame ? (
            <input type="hidden" name="grew_up_in" value={nativePlaceLine} />
          ) : (
            <Field
              label="Grew up in"
              help="Fill only if you grew up somewhere other than your native place."
              className="form-span-all"
            >
              <input
                name="grew_up_in"
                maxLength={80}
                placeholder="City or country they grew up in"
                defaultValue={values?.grew_up_in ?? ""}
                className={inputClass}
              />
            </Field>
          )}
          <Field
            label="Residency status"
            help="Are you a citizen, or living there on a visa or other permit?"
          >
            <Select3d name="citizenship" defaultValue={values?.citizenship ?? ""} className={inputClass}>
              <option value="">Not mentioned</option>
              {lists.residency.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Living arrangement"
            help="Do you live in your own house, with parents, or in a rented house?"
          >
            <Select3d name="living_arrangement" defaultValue={values?.living_arrangement ?? ""} className={inputClass}>
              <option value="">Not mentioned</option>
              {LIVING_ARRANGEMENTS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
        </div>
      </section>
      ) : null}

      {show("work") ? (
      <section className={panelClass(4)} data-step="4">
        <p className="form-3d-kicker">Education & work</p>
        <h2 className="form-3d-title">Education and work</h2>
        <div className="gold-ornament" />
        <div className="form-fields mt-4">
          <Field label="Highest education" required>
            <Select3d
              name="qualification"
              required
              defaultValue={values?.qualification ?? ""}
              prefer={values?.qualification ? [values.qualification] : []}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.educations.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field label="College / university">
            <input
              name="college_name"
              maxLength={160}
              autoComplete="off"
              placeholder="Type the college name — no list to pick from"
              defaultValue={values?.college_name ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label="Working as" required>
            <Select3d
              name="occupation"
              required
              defaultValue={values?.occupation ?? ""}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.occupations.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Employed in"
            help="Type of workplace: private company, government, business, and so on."
          >
            <Select3d
              name="employed_in"
              defaultValue={pickListed(lists.employedIn, values?.employed_in ?? d.employed_in)}
              className={inputClass}
            >
              {lists.employedIn.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field label="Employer name">
            <input
              name="employer_name"
              maxLength={120}
              placeholder="Name of the workplace"
              defaultValue={values?.employer_name ?? d.employer_name}
              className={inputClass}
            />
          </Field>
          <Field label="Annual income">
            <Select3d
              name="income_band"
              defaultValue={pickListed(lists.incomes, values?.income_band ?? d.income_band)}
              className={inputClass}
            >
              {lists.incomes.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Want to settle abroad?"
            help="Yes to live outside India, No to stay in India, or Open if either is fine."
          >
            <Select3d name="settle_abroad" defaultValue={values?.settle_abroad ?? ""} className={inputClass}>
              <option value="">Not mentioned</option>
              {SETTLE_ABROAD.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Future ambition"
            help="Optional. One line about a goal you have."
          >
            <input
              name="future_ambition"
              maxLength={120}
              autoComplete="off"
              placeholder="If any — one line"
              defaultValue={values?.future_ambition ?? ""}
              className={inputClass}
            />
          </Field>
        </div>
      </section>
      ) : null}

      {show("personal") ? (
      <section className={panelClass(2)} data-step="2">
        <p className="form-3d-kicker">Personal</p>
        <h2 className="form-3d-title">Health and habits</h2>
        <div className="gold-ornament" />
        <div className="form-fields is-dense mt-4">
          <Field label="Diet">
            <Select3d
              name="diet"
              defaultValue={pickListed(lists.diets, values?.diet ?? d.diet)}
              prefer={[values?.diet ?? d.diet]}
              className={inputClass}
            >
              {lists.diets.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Disability"
            help="Share only if there is a physical disability."
          >
            <Select3d
              name="physical_status"
              defaultValue={values?.physical_status ?? ""}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.physicalStatuses.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Health status"
            className="form-span-all"
            help="Optional. Mention any health issue, such as BP, sugar or thyroid."
          >
            <textarea
              name="health_notes"
              maxLength={400}
              rows={2}
              placeholder="Blood pressure, sugar, thyroid, or any other issue you wish to mention."
              defaultValue={values?.health_notes ?? ""}
              className={inputClass}
            />
          </Field>
          <HopePicker
            className="form-span-all"
            label="Hobbies and interests"
            name="hobby_list"
            options={lists.hobbies}
            selected={asStringList(values?.hobby_list)}
          />
        </div>
      </section>
      ) : null}

      {show("faith") ? (
      <section className={panelClass(6)} data-step="6">
        <p className="form-3d-kicker">Faith & Kundali</p>
        <h2 className="form-3d-title">Faith & Kundali</h2>
        <div className="gold-ornament" />
        <div className="form-fields mt-4">
          <Field label="Religion" required>
            <Select3d
              name="religion_id"
              required
              value={religionId}
              prefer={religionId ? [religionId] : []}
              onChange={(e) => setReligionId(e.target.value)}
              className={inputClass}
            >
              <option value="">Select</option>
              {faiths.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Community"
            help="Your community or caste, if you wish to share it."
          >
            <Select3d
              name="community_id"
              defaultValue={values?.community_id ?? ""}
              key={religionId || "religion"}
              prefer={values?.community_id ? [values.community_id] : []}
              disabled={!religionId}
              letters
              className={inputClass}
            >
              <option value="">{religionId ? "Select" : "Pick a religion first"}</option>
              {communityChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Sub-community"
            help="Optional. A smaller group within your community."
          >
            <input
              name="sub_community"
              maxLength={80}
              placeholder="Sub-caste or sub-community, if any"
              defaultValue={values?.sub_community ?? ""}
              className={inputClass}
            />
          </Field>
          <Field
            label="Gothra"
            help="Optional. You may choose Not applicable or Dont Know."
          >
            <Select3d
              name="gotra"
              defaultValue={values?.gotra ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW, GOTRA_OTHER]}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.gotras.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
        </div>
        <OptionalSetupDetails wizard={wizard} label="Kundali details">
          <p className="atelier-lede">
            Date of birth alone is not enough for Kundali. Add time of birth, Rashi and Nakshatra here to unlock Kundali matching. Leave blank if you do not know yet.
          </p>
          <div className="form-fields mt-4">
          <Field label="Time of birth">
            <BirthTimePicker name="birth_time" defaultValue={values?.birth_time ?? ""} />
          </Field>
          <Field label="City of birth">
            <input
              name="birth_city"
              maxLength={80}
              placeholder="City where they were born"
              defaultValue={values?.birth_city ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label="Rashi" help="Moon sign. Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="rashi"
              defaultValue={values?.rashi ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              keepOrder
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.rashis.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Lagna" help="Ascendant sign. Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="lagna"
              defaultValue={values?.lagna ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              keepOrder
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.rashis.map((item) => (
                <option key={`lagna-${item}`} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Nakshatra" help="Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="nakshatra"
              defaultValue={values?.nakshatra ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              keepOrder
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.nakshatras.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Nakshatra pada" help="Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="nakshatra_pada"
              defaultValue={values?.nakshatra_pada ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.nakshatraPadas.map((item) => (
                <option key={item} value={item}>
                  {item === DONT_KNOW || item === NOT_APPLICABLE ? choiceLabel(item) : `Pada ${item}`}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Gana" help="Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="gana"
              defaultValue={values?.gana ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.ganas.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Yoni animal" help="Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="yoni_animal"
              defaultValue={values?.yoni_animal ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.yoniAnimals.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Mangalik" help="Anyone may choose Not applicable or Dont Know.">
            <Select3d
              name="manglik"
              defaultValue={values?.manglik ?? ""}
              prefer={[NOT_APPLICABLE, DONT_KNOW]}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.manglik.map((item) => (
                <option key={item} value={item}>
                  {choiceLabel(item)}
                </option>
              ))}
            </Select3d>
          </Field>
          </div>
        </OptionalSetupDetails>
      </section>
      ) : null}

      {show("about") ? (
      <section className={panelClass(3)} data-step="3">
        <p className="form-3d-kicker">Introduction</p>
        <h2 className="form-3d-title">Introduce yourself in the way that feels natural</h2>
        <div className="gold-ornament" />
        <IntroductionPath
          profileId={String(values?.id ?? "")}
          userId={userId ?? ""}
          about={aboutDefault}
          video={video ?? (hasVideo ? { id: "saved", kind: "video", storage_path: "" } : null)}
          audio={audio ?? (hasAudio ? { id: "saved", kind: "audio", storage_path: "" } : null)}
          self={self}
          watermark={watermarkLine(displayFirstName(values?.subject_full_name ?? ""))}
          onGate={onIntroGate}
        />
      </section>
      ) : null}

      {show("family") ? (
      <section className={panelClass(5)} data-step="5">
        <p className="form-3d-kicker">Family</p>
        <h2 className="form-3d-title">Family background</h2>
        <div className="gold-ornament" />
        <OptionalSetupDetails wizard={wizard} label="Family details">
        <p className="atelier-lede">
          Say as much as you wish — brothers, sisters, what parents do, and where the family lives.
        </p>
        <div className="form-fields is-dense mt-4">
          <Field
            label="Family type"
            help="Nuclear: parents and children only. Joint: many relatives live together."
          >
            <Select3d
              name="family_type"
              defaultValue={pickListed(lists.families, values?.family_type ?? d.family_type)}
              className={inputClass}
            >
              {lists.families.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field
            label="Family living standard"
            help="A broad sense of the household’s means — not a test, only what the family is comfortable saying."
          >
            <Select3d
              name="family_status"
              defaultValue={values?.family_status ?? ""}
              className={inputClass}
            >
              <option value="">Not mentioned</option>
              {lists.familyStatuses.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field label="Where the family lives" className="form-span-all">
            <input
              name="family_location"
              maxLength={120}
              autoComplete="off"
              placeholder="City and area"
              defaultValue={
                values?.family_location?.trim() ||
                (nativeCity && nativeState ? `${nativeCity}, ${nativeState}` : "")
              }
              className={inputClass}
            />
          </Field>
          <SiblingCounts
            label="Brothers"
            marriedLabel="Married brothers"
            totalName="brothers_count"
            marriedName="brothers_married_count"
            totalDefault={values?.brothers_count}
            marriedDefault={values?.brothers_married_count}
          />
          <SiblingCounts
            label="Sisters"
            marriedLabel="Married sisters"
            totalName="sisters_count"
            marriedName="sisters_married_count"
            totalDefault={values?.sisters_count}
            marriedDefault={values?.sisters_married_count}
          />
          <Field label="Father's name">
            <input
              name="father_name"
              maxLength={80}
              autoComplete="off"
              placeholder="Given name"
              defaultValue={values?.father_name ?? ""}
              className={inputClass}
            />
          </Field>
          <Field label="Mother's name">
            <input
              name="mother_name"
              maxLength={80}
              autoComplete="off"
              placeholder="Given name"
              defaultValue={values?.mother_name ?? ""}
              className={inputClass}
            />
          </Field>
          <HopePicker
            label="Father's profession"
            name="father_occupation"
            options={PARENT_PROFESSION_OPTIONS}
            selected={parseParentTags(values?.father_occupation)}
            help="You can tick more than one. Choose Dont Know if unsure."
          />
          <HopePicker
            label="Mother's profession"
            name="mother_occupation"
            options={PARENT_PROFESSION_OPTIONS}
            selected={parseParentTags(values?.mother_occupation)}
            help="You can tick more than one. Choose Dont Know if unsure."
          />
          <div className="field-3d form-span-all">
            <span className="field-3d-label">
              About the family
              <FieldHelp text={`Up to ${FAMILY_NOTE_MAX} characters.`} />
            </span>
            <AboutEditor
              name="siblings_note"
              min={0}
              max={FAMILY_NOTE_MAX}
              key={values?.siblings_note ? "family-note-saved" : "family-note-new"}
              placeholder="Whatever you wish to say about the family."
              defaultValue={values?.siblings_note ?? ""}
            />
          </div>
        </div>
        </OptionalSetupDetails>
      </section>
      ) : null}

      {show("partner") ? (
      <section className={panelClass(7)} data-step="7">
        <p className="form-3d-kicker">Partner preference</p>
        <h2 className="form-3d-title">Partner preference</h2>
        <div className="gold-ornament" />
        <p className="atelier-lede">
          {wizard
            ? "Keep the defaults and save now, or choose what matters to you. You can change this later."
            : "Set the preferences that matter to you."}
        </p>
        <OptionalSetupDetails wizard={wizard} label="Set partner preferences">
        <div className="form-fields mt-4">
          <Field label="Age from">
            <Select3d
              name="pref_age_min"
              defaultValue={String(values?.pref_age_min ?? d.pref_age_min)}
              className={inputClass}
            >
              {Array.from({ length: 43 }, (_, i) => 18 + i).map((n) => (
                <option key={n} value={n}>
                  {n} years
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Age to">
            <Select3d
              name="pref_age_max"
              defaultValue={String(values?.pref_age_max ?? d.pref_age_max)}
              className={inputClass}
            >
              {Array.from({ length: 43 }, (_, i) => 18 + i).map((n) => (
                <option key={n} value={n}>
                  {n} years
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Height from">
            <Select3d
              name="pref_height_min"
              defaultValue={String(
                pickListed(
                  lists.heights.map(String),
                  String(values?.pref_height_min ?? d.pref_height_min),
                ),
              )}
              className={inputClass}
            >
              {lists.heights.map((h) => (
                <option key={`min-${h}`} value={h}>
                  {h} cm
                </option>
              ))}
            </Select3d>
          </Field>
          <Field label="Height to">
            <Select3d
              name="pref_height_max"
              defaultValue={String(
                pickListed(
                  lists.heights.map(String),
                  String(values?.pref_height_max ?? d.pref_height_max),
                ),
              )}
              className={inputClass}
            >
              {lists.heights.map((h) => (
                <option key={`max-${h}`} value={h}>
                  {h} cm
                </option>
              ))}
            </Select3d>
          </Field>
          <HopePicker
            label="Marital status"
            name="pref_maritals"
            anyValue={HOPE_ANY.marital}
            anyLabel="Any marital status"
            options={lists.marital}
            selected={hopeValues(values, "pref_maritals", "pref_marital")}
          />
          <HopePicker
            label="Mother tongue"
            name="pref_tongues"
            anyValue={HOPE_ANY.language}
            anyLabel="Any"
            options={lists.tongues}
            prefer={values?.mother_tongue ? [values.mother_tongue] : []}
            selected={hopeValues(values, "pref_tongues")}
          />
          <HopePicker
            label="Religion"
            name="pref_religions"
            anyValue={HOPE_ANY.religion}
            anyLabel="Any"
            options={faiths.map((r) => r.name)}
            prefer={faiths.filter((r) => r.id === religionId).map((r) => r.name)}
            selected={hopeValues(values, "pref_religions")}
          />
          <HopePicker
            label="Community / caste"
            name="pref_communities"
            anyValue={HOPE_ANY.community}
            anyLabel="Any community (Caste no bar)"
            options={casteNames}
            prefer={communities.filter((c) => c.id === values?.community_id).map((c) => c.name)}
            selected={hopeValues(values, "pref_communities")}
          />
          <HopePicker
            label="Country living in"
            name="pref_countries"
            anyValue={HOPE_ANY.country}
            anyLabel="Any"
            options={lists.hopeCountries}
            prefer={[currentCountry, nativeCountry]}
            selected={prefCountries}
            onChange={setPrefCountries}
          />
          <HopePicker
            key={indiaPlace ? "state-india" : "state-abroad"}
            label="State living in"
            name="pref_states"
            anyValue={HOPE_ANY.state}
            anyLabel="Any"
            options={lists.states}
            prefer={[currentState, nativeState]}
            selected={indiaPlace ? prefStates : [HOPE_ANY.state]}
            onChange={setPrefStates}
            disabled={!indiaPlace}
            disabledHint="Used only when India is chosen as a country."
          />
          <HopePicker
            key={!indiaPlace ? "city-abroad" : anyPrefState ? "city-any-state" : `city-${[...prefStates].sort().join("|")}`}
            label="City / district"
            name="pref_cities"
            anyValue={HOPE_ANY.city}
            anyLabel="Any"
            options={prefCityOptions}
            prefer={[currentCity, nativeCity]}
            selected={
              !indiaPlace || anyPrefState
                ? [HOPE_ANY.city]
                : hopeValues(values, "pref_cities").filter(
                    (c) => c === HOPE_ANY.city || prefCityOptions.includes(c),
                  )
            }
            disabled={!indiaPlace || anyPrefState}
            disabledHint={
              !indiaPlace
                ? "Used only when India is chosen as a country."
                : "To choose cities, first choose one or more states instead of Any."
            }
          />
          <Field
            label="Is horoscopic match preferred?"
            help="Do you want horoscope (kundali) matching?"
          >
            <Select3d
              name="pref_horoscope"
              defaultValue={hopeValues(values, "pref_horoscope")[0] ?? "Does not matter"}
              prefer={[NOT_APPLICABLE]}
              className={inputClass}
            >
              {lists.horoscopePref.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <HopePicker
            label="Education"
            name="pref_educations"
            anyValue={HOPE_ANY.education}
            anyLabel="Any"
            options={lists.educations}
            prefer={values?.qualification ? [values.qualification] : []}
            selected={hopeValues(values, "pref_educations", "pref_education")}
          />
          <HopePicker
            label="Working as"
            name="pref_occupations"
            anyValue={HOPE_ANY.occupation}
            anyLabel="Any"
            options={lists.occupations}
            prefer={values?.occupation ? [values.occupation] : []}
            selected={hopeValues(values, "pref_occupations", "pref_occupation")}
          />
          <HopePicker
            label="Annual income"
            help="The lowest yearly income you expect, for example above ₹10 lakh."
            name="pref_incomes"
            anyValue={HOPE_ANY.income}
            anyLabel="Any"
            options={lists.hopeIncomes}
            prefer={values?.income_band ? [values.income_band] : []}
            selected={hopeValues(values, "pref_incomes")}
            alphabetize={false}
          />
          <HopePicker
            label="Diet"
            name="pref_diets"
            anyValue={HOPE_ANY.diet}
            anyLabel="Any"
            options={lists.diets}
            prefer={values?.diet ? [values.diet] : []}
            selected={hopeValues(values, "pref_diets")}
          />
        </div>
        </OptionalSetupDetails>
      </section>
      ) : null}

      {wizard && wizardStep > 1 ? (
        <WizardStepBar
          step={wizardStep}
          total={lastWizardStep}
          ready={stepReady}
          optional={stepOptional}
          reason={stepReason}
          onBack={() => moveWizard(wizardStep - 1)}
          onSkip={() => {
            if (wizardStep >= lastWizardStep) return;
            moveWizard(wizardStep + 1);
          }}
        />
      ) : null}
      {wizard && wizardStep === lastWizardStep ? (
        <div className="profile-readiness">
          <div>
            <h3>What happens next</h3>
            <ul>
              <li>Finish any remaining essentials and add a profile photo if you skipped it.</li>
              <li>Our team usually reviews the completed profile within two to three days.</li>
              <li>Once approved, you can start sending interests.</li>
            </ul>
          </div>
        </div>
      ) : null}
      {wizard && error && wizardStep < lastWizardStep ? (
        <p className="profile-wizard-error">{error}</p>
      ) : null}
      {!wizard || wizardStep === lastWizardStep ? (
        <div className="form-3d-actions">
          {error ? (
            <p className="atelier-alert w-full">
              {error}
            </p>
          ) : null}
          {cancelHref ? (
            <Link href={cancelHref} replace className={`${btnHeroGhost} form-3d-cancel`}>
              {mode === "edit" && !editDirty ? "Exit" : "Cancel"}
            </Link>
          ) : null}
          {wizard ? (
            <button type="submit" name="save_intent" value="draft" formNoValidate className={btnHeroGhost}>
              Save draft
            </button>
          ) : null}
          {mode === "edit" && editDirty && !stepReady && !stepOptional ? (
            <p className="form-3d-hint">Fill every * field on this page, then Save turns green.</p>
          ) : null}
          {wizard && wizardStep === lastWizardStep && !stepReady && !stepOptional ? (
            <p className="form-3d-hint">Fill every * field on this page, then Save & Finish turns green.</p>
          ) : null}
          {mode === "edit" && nextTabHref ? (
            editDirty ? (
              <SaveButton
                label="Save & Next"
                intent="next"
                enabled={stepReady || stepOptional}
                reason={stepReason || "Fill the empty * field."}
              />
            ) : (
              <Link href={nextTabHref} replace className={`${btnHero} form-3d-save`}>
                Next
              </Link>
            )
          ) : null}
          <SaveButton
            ghost={mode === "edit" && Boolean(nextTabHref)}
            label={wizard ? "Save & Finish" : mode === "edit" ? "Save" : undefined}
            enabled={
              (wizard && wizardStep === lastWizardStep && (stepReady || stepOptional)) ||
              (mode === "edit" && editDirty && (stepReady || stepOptional))
            }
            reason={
              mode === "edit" && !editDirty
                ? "Nothing changed. Tap Exit to leave."
                : stepReason || "Fill the empty * field."
            }
          />
        </div>
      ) : null}
    </form>
  );
}
