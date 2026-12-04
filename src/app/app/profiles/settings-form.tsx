"use client";

import { HopePicker } from "@/app/app/profiles/hope-picker";
import { saveProfileSettings } from "@/app/app/match/actions";
import { PushAlertsControl } from "@/components/push-alerts";
import { Select3d } from "@/components/select3d";
import type { ProfileSettings } from "@/lib/match/profile-settings";
import { btnHero } from "@/lib/ui/classes";
import { SaveSubmit } from "@/components/save-submit";

function Toggle({
  name,
  title,
  hint,
  checked,
}: {
  name: string;
  title: string;
  hint: string;
  checked: boolean;
}) {
  return (
    <label className="set-row">
      <span>
        <b>{title}</b>
        <small>{hint}</small>
      </span>
      <input
        type="checkbox"
        className="set-switch"
        name={name}
        role="switch"
        defaultChecked={checked}
        aria-label={title}
      />
    </label>
  );
}

export function SettingsForm({
  profileId,
  profileLabel,
  canPause = true,
  values,
  communities = [],
  cities = [],
}: {
  profileId: string;
  profileLabel?: string;
  canPause?: boolean;
  values: ProfileSettings;
  communities?: string[];
  cities?: string[];
}) {
  return (
    <div className="set-panel">
      <form action={saveProfileSettings} key={profileId}>
      <input type="hidden" name="profile_id" value={profileId} />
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
          Premium settings
        </p>
        <h2 style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>Privacy, discovery and alerts</h2>
        <p className="set-lead" style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>
          {profileLabel
            ? `These choices apply only to ${profileLabel}. Switch the profile in use on Home to set another.`
            : "Control who sees you, and what reaches you. Changes apply at once."}
        </p>
      </div>

      <section>
        <h3>Privacy</h3>
        <Toggle
          name="hide_last_seen"
          title="Hide last seen"
          hint="Other families will not see when you were last on MarriageConnect."
          checked={values.hideLastSeen}
        />
        <Toggle
          name="hide_photo_until_accept"
          title="Lock photographs and video"
          hint="Show your photos and introduction video only after you accept their interest."
          checked={values.hidePhotoUntilAccept}
        />
        <Toggle
          name="hide_details_until_accept"
          title="Lock profile details"
          hint="Age, place, religion and community stay open. Everything else stays locked until you accept."
          checked={values.hideDetailsUntilAccept}
        />
        <div className="set-row set-row-select">
          <span>
            <b>Contact release</b>
            <small>When another family may see your mobile and email. Open the list — three options.</small>
          </span>
          <Select3d
            name="contact_release_mode"
            defaultValue={values.contactReleaseMode}
            aria-label="Contact release options"
          >
            <option value="sent_interest">After they send interest (default)</option>
            <option value="accepted_interest">Only after you accept their interest</option>
            <option value="never">Never release mobile or email</option>
          </Select3d>
        </div>
        <HopePicker
          label="Hide from these communities"
          name="hide_from_communities"
          options={communities}
          selected={values.hideFromCommunities}
          help="Members of a chosen community will not see this profile in Discover. People already in your Inbox can still open it."
        />
        <HopePicker
          label="Hide from these cities"
          name="hide_from_cities"
          options={cities}
          selected={values.hideFromCities}
          help="Members who live in a chosen city will not see this profile in Discover. People already in your Inbox can still open it."
        />
      </section>

      <section>
        <h3>Discovery</h3>
        {canPause ? (
          <Toggle
            name="pause_profile"
            title="Pause my profile"
            hint="Hide this profile from Search. Inbox and chat stay with families you already know. You can still Search."
            checked={values.paused}
          />
        ) : (
          <p className="set-note">Pause is available after this profile is live.</p>
        )}
      </section>

      <section>
        <h3>Alerts</h3>
        <PushAlertsControl />
        <Toggle
          name="notify_profile_views"
          title="Someone viewed my profile"
          hint="Get an alert when another member opens your profile."
          checked={values.notifyProfileViews}
        />
      </section>

      {values.paused ? (
        <p className="set-note">Your profile is paused and hidden from Search.</p>
      ) : null}

      <SaveSubmit label="Save settings" className={`${btnHero} set-save`} />
      </form>
    </div>
  );
}
