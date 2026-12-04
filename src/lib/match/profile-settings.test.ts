import { describe, expect, it } from "vitest";
import {
  canAlertInterest,
  canAlertProfileView,
  contactMayRelease,
  flagOn,
  parseContactReleaseMode,
  readProfileSettings,
  settingsPayloadFromForm,
} from "./profile-settings";

describe("profile settings", () => {
  it("defaults privacy and alerts", () => {
    const settings = readProfileSettings({ status: "active" }, {});
    expect(settings.hideLastSeen).toBe(false);
    expect(settings.hidePhotoUntilAccept).toBe(true);
    expect(settings.notifyProfileViews).toBe(true);
    expect(settings.notifyInterest).toBe(true);
    expect(settings.notifyMatchEmail).toBe(true);
    expect(settings.notifyWhatsapp).toBe(true);
    expect(settings.paused).toBe(false);
  });

  it("keeps two profiles' settings independent", () => {
    const bride = readProfileSettings({
      hide_last_seen: true,
      notify_interest: false,
      hide_photo_until_accept: false,
      status: "active",
    });
    const groom = readProfileSettings({
      hide_last_seen: false,
      notify_interest: true,
      hide_photo_until_accept: true,
      status: "hidden",
    });
    expect(bride.hideLastSeen).toBe(true);
    expect(groom.hideLastSeen).toBe(false);
    expect(bride.notifyInterest).toBe(false);
    expect(groom.notifyInterest).toBe(true);
    expect(bride.paused).toBe(false);
    expect(groom.paused).toBe(true);
  });

  it("reads pause", () => {
    expect(readProfileSettings({ status: "hidden", incognito_browse: true }).paused).toBe(true);
    expect(canAlertProfileView({ notify_profile_views: false })).toBe(false);
    expect(canAlertInterest({ notify_interest: false })).toBe(true);
    expect(flagOn(undefined, false)).toBe(false);
  });

  it("releases contact after send, after accept, or never", () => {
    expect(parseContactReleaseMode(undefined)).toBe("sent_interest");
    expect(contactMayRelease("sent_interest", { sentByMe: true })).toBe(true);
    expect(contactMayRelease("sent_interest", { sentByMe: false, accepted: false })).toBe(false);
    expect(contactMayRelease("sent_interest", { received: true })).toBe(true);
    expect(contactMayRelease("accepted_interest", { sentByMe: true, accepted: false })).toBe(false);
    expect(contactMayRelease("accepted_interest", { accepted: true })).toBe(true);
    expect(contactMayRelease("never", { sentByMe: true, accepted: true })).toBe(false);
    expect(readProfileSettings({}).contactReleaseMode).toBe("sent_interest");
  });

  it("reads hide lists and keeps details unlocked unless asked", () => {
    const settings = readProfileSettings({
      hide_details_until_accept: true,
      hide_from_communities: ["Brahmin", "Lingayat"],
      hide_from_cities: "Bengaluru|Mysuru",
    });
    expect(settings.hideDetailsUntilAccept).toBe(true);
    expect(settings.hideFromCommunities).toEqual(["Brahmin", "Lingayat"]);
    expect(settings.hideFromCities).toEqual(["Bengaluru", "Mysuru"]);
    expect(readProfileSettings({ status: "active" }).hideDetailsUntilAccept).toBe(false);
    expect(readProfileSettings({ status: "active" }).hideFromCommunities).toEqual([]);
  });

  it("saves every settings choice and does not pause a draft", () => {
    const form = new FormData();
    form.set("hide_last_seen", "on");
    form.set("hide_photo_until_accept", "on");
    form.set("hide_details_until_accept", "on");
    form.set("contact_release_mode", "never");
    form.set("notify_profile_views", "on");
    form.append("hide_from_communities", "Brahmin");
    form.append("hide_from_communities", " Brahmin ");
    form.append("hide_from_cities", "Bengaluru");
    form.set("pause_profile", "on");
    expect(settingsPayloadFromForm(form, "active")).toEqual({
      hide_last_seen: true,
      hide_photo_until_accept: true,
      hide_details_until_accept: true,
      contact_release_mode: "never",
      notify_profile_views: true,
      hide_from_communities: ["Brahmin"],
      hide_from_cities: ["Bengaluru"],
      status: "hidden",
    });
    const draft = settingsPayloadFromForm(form, "draft");
    expect(draft.status).toBeUndefined();
    const inReview = settingsPayloadFromForm(form, "pending_review");
    expect(inReview.status).toBeUndefined();
    expect(inReview.hide_last_seen).toBe(true);
    const live = new FormData();
    live.set("hide_last_seen", "on");
    expect(settingsPayloadFromForm(live, "active").status).toBeUndefined();
    expect(settingsPayloadFromForm(live, "on_hold").status).toBeUndefined();
    const cleared = new FormData();
    expect(settingsPayloadFromForm(cleared, "hidden")).toMatchObject({
      hide_last_seen: false,
      hide_photo_until_accept: false,
      notify_profile_views: false,
      hide_from_communities: [],
      hide_from_cities: [],
      contact_release_mode: "sent_interest",
      status: "active",
    });
  });
});
