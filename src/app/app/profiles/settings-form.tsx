"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { saveProfileSettings } from "@/app/app/match/actions";
import { SettingsListPicker } from "@/app/app/profiles/settings-list-picker";
import { PushAlertsControl } from "@/components/push-alerts";
import {
  PROFILE_SETTINGS_COLUMNS,
  type PauseStatus,
  type ProfileSettings,
  type ProfileSettingsColumn,
  type SettingsSaveResult,
} from "@/lib/match/profile-settings";
import { btnHero, btnHeroGhost } from "@/lib/ui/classes";

function sameNames(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((name, index) => name === right[index]);
}

function cloneSettings(values: ProfileSettings): ProfileSettings {
  return {
    ...values,
    hideFromCommunities: [...new Set(values.hideFromCommunities)],
    hideFromCities: [...new Set(values.hideFromCities)],
  };
}

function settingsMatch(a: ProfileSettings, b: ProfileSettings) {
  return (
    a.hideLastSeen === b.hideLastSeen &&
    a.hidePhotoUntilAccept === b.hidePhotoUntilAccept &&
    a.hideDetailsUntilAccept === b.hideDetailsUntilAccept &&
    a.contactReleaseMode === b.contactReleaseMode &&
    a.notifyProfileViews === b.notifyProfileViews &&
    a.paused === b.paused &&
    sameNames(a.hideFromCommunities, b.hideFromCommunities) &&
    sameNames(a.hideFromCities, b.hideFromCities)
  );
}

function Toggle({
  name,
  title,
  hint,
  checked,
  onChange,
}: {
  name: string;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <label className="set-row">
      <span>
        <b id={`${id}-title`}>{title}</b>
        <small id={`${id}-hint`}>{hint}</small>
      </span>
      <input
        type="checkbox"
        className="set-switch"
        name={name}
        role="switch"
        checked={checked}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export function SettingsForm({
  profileId,
  profileLabel = "this profile",
  values,
  pauseStatus = values.paused ? "hidden" : "active",
  available = PROFILE_SETTINGS_COLUMNS,
  communities = [],
  cities = [],
}: {
  profileId: string;
  profileLabel?: string;
  pauseStatus?: PauseStatus | null;
  values: ProfileSettings;
  available?: readonly ProfileSettingsColumn[];
  communities?: string[];
  cities?: string[];
}) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [result, action, pending] = useActionState(saveProfileSettings, null);
  const [draft, setDraft] = useState(() => cloneSettings(values));
  const [baseline, setBaseline] = useState(() => cloneSettings(values));
  const [dismissed, setDismissed] = useState<SettingsSaveResult | null>(null);
  const [pauseEdit, setPauseEdit] = useState<{
    checked: boolean;
    from: PauseStatus;
    before: SettingsSaveResult | null;
  } | null>(null);
  const feedback = result !== dismissed ? result : null;
  const supported = new Set(available);
  const canSave = available.length > 0 || pauseStatus !== null;
  const editedPause = result?.kind !== "saved" || result === pauseEdit?.before ? pauseEdit : null;
  const pauseBaseline = pauseStatus && (editedPause?.from ?? pauseStatus);
  const pauseChecked = editedPause?.checked ?? baseline.paused;
  const dirty = useMemo(
    () => !settingsMatch({ ...draft, paused: pauseChecked }, baseline),
    [baseline, draft, pauseChecked],
  );

  const savedResult = useRef<SettingsSaveResult | null>(null);

  useEffect(() => {
    const form = formRef.current;
    // React resets action forms during commit, when React event handlers are paused.
    // Block the native reset so a failed submission leaves all selections intact.
    function keepDraft(event: Event) {
      event.preventDefault();
    }
    form?.addEventListener("reset", keepDraft);
    return () => form?.removeEventListener("reset", keepDraft);
  }, []);

  useEffect(() => {
    const next = cloneSettings(values);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
    setDraft(next);
    setBaseline(next);
    setPauseEdit(null);
    setDismissed(null);
    savedResult.current = null;
  }, [profileId]); // eslint-disable-line react-hooks/exhaustive-deps -- reload only when the working profile changes

  useEffect(() => {
    if (!feedback || feedback.kind !== "saved" || savedResult.current === feedback) return;
    savedResult.current = feedback;
    const next = cloneSettings({ ...draft, paused: pauseChecked });
    setBaseline(next);
    setDraft(next);
    setPauseEdit(null);
  }, [feedback, draft, pauseChecked]);

  function change<K extends keyof ProfileSettings>(key: K, value: ProfileSettings[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setDismissed(result);
  }

  return (
    <div className="set-panel">
      <div
        className="set-lead-plate"
        style={{
          background: "#fffdf8",
          border: "1px solid #c9ae82",
          borderRadius: "0.9rem",
          padding: "0.7rem 0.9rem 0.75rem",
          marginBottom: "0.85rem",
          boxShadow: "inset 0 1px 0 #fff, 0 3px 0 #c9ae82",
        }}
      >
        <p className="set-kicker" style={{ color: "#6f1d1b", WebkitTextFillColor: "#6f1d1b" }}>
          Profile settings
        </p>
        <h2 style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>Privacy, discovery and alerts</h2>
        <p className="set-lead" style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>
          {`Applies to ${profileLabel}.`}
        </p>
      </div>
      <form ref={formRef} action={action} aria-label="Profile settings">
        <input type="hidden" name="profile_id" value={profileId} />
        {pauseBaseline && <input type="hidden" name="pause_status" value={pauseBaseline} />}
        {available.length < PROFILE_SETTINGS_COLUMNS.length && (
          <p className="set-note">Only available settings are shown.</p>
        )}
        <fieldset disabled={pending} className="m-0 min-w-0 border-0 p-0">
          {available.some((name) => name !== "notify_profile_views") && (
            <section>
              <h3>Privacy</h3>
              {supported.has("hide_last_seen") && (
                <Toggle
                  name="hide_last_seen"
                  title="Hide last seen"
                  hint="Hide when you were last active."
                  checked={draft.hideLastSeen}
                  onChange={(checked) => change("hideLastSeen", checked)}
                />
              )}
              {supported.has("hide_photo_until_accept") && (
                <Toggle
                  name="hide_photo_until_accept"
                  title="Lock photographs and video"
                  hint="Visible only after an interest is accepted."
                  checked={draft.hidePhotoUntilAccept}
                  onChange={(checked) => change("hidePhotoUntilAccept", checked)}
                />
              )}
              {supported.has("hide_details_until_accept") && (
                <Toggle
                  name="hide_details_until_accept"
                  title="Lock profile details"
                  hint="Full details visible only after an interest is accepted."
                  checked={draft.hideDetailsUntilAccept}
                  onChange={(checked) => change("hideDetailsUntilAccept", checked)}
                />
              )}
              {supported.has("contact_release_mode") && (
                <div className="set-row set-row-select">
                  <label htmlFor={`${id}-contact`}>
                    <b id={`${id}-contact-title`}>Contact release</b>
                    <small id={`${id}-contact-hint`}>When your mobile and email become visible.</small>
                  </label>
                  <div className="select-3d">
                    <select
                      id={`${id}-contact`}
                      name="contact_release_mode"
                      className="select-3d-trigger"
                      style={{ appearance: "auto", display: "block", fontSize: "1rem" }}
                      aria-labelledby={`${id}-contact-title`}
                      aria-describedby={`${id}-contact-hint`}
                      value={draft.contactReleaseMode}
                      onChange={(event) => change("contactReleaseMode", event.target.value as ProfileSettings["contactReleaseMode"])}
                    >
                      <option value="sent_interest">After interest is sent</option>
                      <option value="accepted_interest">After interest is accepted</option>
                      <option value="never">Never release mobile or email</option>
                    </select>
                  </div>
                </div>
              )}
              {supported.has("hide_from_communities") && (
                <SettingsListPicker
                  label="Hide from these communities"
                  name="hide_from_communities"
                  options={communities}
                  saved={values.hideFromCommunities}
                  picked={draft.hideFromCommunities}
                  onChange={(picked) => change("hideFromCommunities", picked)}
                  help="Hidden from Discover for these communities."
                />
              )}
              {supported.has("hide_from_cities") && (
                <SettingsListPicker
                  label="Hide from these cities"
                  name="hide_from_cities"
                  options={cities}
                  saved={values.hideFromCities}
                  picked={draft.hideFromCities}
                  onChange={(picked) => change("hideFromCities", picked)}
                  help="Hidden from Discover for these cities."
                />
              )}
            </section>
          )}

          <section>
            <h3>Discovery</h3>
            {pauseBaseline ? (
              <Toggle
                name="pause_profile"
                title="Pause my profile"
                hint="Hide from Search. Existing Inbox and chats stay."
                checked={pauseChecked}
                onChange={(checked) => {
                  setPauseEdit({ checked, from: pauseBaseline, before: result });
                  setDismissed(result);
                }}
              />
            ) : (
              <p className="set-note">Available once your profile is live.</p>
            )}
            {pauseChecked && <p className="set-note">Profile paused.</p>}
          </section>

          <section>
            <h3>Alerts</h3>
            <p className="set-lead mb-2">Alerts on this device.</p>
            <PushAlertsControl />
            {supported.has("notify_profile_views") && (
              <Toggle
                name="notify_profile_views"
                title="Someone viewed my profile"
                hint="Alert when a member opens your profile."
                checked={draft.notifyProfileViews}
                onChange={(checked) => change("notifyProfileViews", checked)}
              />
            )}
          </section>
        </fieldset>
        {canSave && (
          <button
            type="submit"
            className={`${dirty && !pending ? btnHero : btnHeroGhost} set-save min-h-11`}
            disabled={pending || !dirty}
            aria-busy={pending}
          >
            {pending ? "Saving…" : "Save settings"}
          </button>
        )}
        <div role="status" aria-atomic="true">
          {pending ? <p className="set-lead">Saving settings…</p> : feedback?.kind === "saved" ? (
            <p className="browse-flash">Settings saved.</p>
          ) : null}
        </div>
        {!pending && feedback?.kind === "error" && (
          <p className="browse-flash is-warn" role="alert">{feedback.message}</p>
        )}
      </form>
    </div>
  );
}
