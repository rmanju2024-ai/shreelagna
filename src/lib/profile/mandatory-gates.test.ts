import { describe, expect, it } from "vitest";
import { detailsVisible } from "@/lib/match/photo-privacy";
import {
  canInitiateConnect,
  canReplyOnInboundThread,
  completenessScore,
  isProfileComplete,
} from "@/lib/profile/completeness";
import { otherProfileLocked } from "@/lib/profile/view-gate";
import { listsFromSeed } from "@/lib/profile/form-lists-seed";
import { parseProfileForm } from "@/lib/validation/profile";

const complete = {
  subjectFullName: "Meera Iyer",
  surname: "Iyer",
  dateOfBirth: "1998-01-15",
  currentCity: "Bengaluru",
  heightCm: 162,
  maritalStatus: "never_married",
  qualification: "B.E.",
  occupation: "Engineer",
  about: "A".repeat(80),
  communityId: "c1",
  preferNotCommunity: false,
  hasApprovedPhoto: true,
  emailOtpVerified: true,
  subjectMobile: "9876543210",
  phoneOtpVerified: true,
  smsOtpRequired: true,
};

const lists = listsFromSeed();

const formBase = {
  creator_relationship: "parent",
  profile_type: "vadhu",
  subject_full_name: "Meera Iyer",
  surname: "Iyer",
  date_of_birth: "1998-01-15",
  mother_tongue: "Tamil",
  height_cm: 162,
  marital_status: "never_married",
  diet: "Vegetarian",
  native_country: "India",
  native_state: "Tamil Nadu",
  native_city: "Chennai",
  current_country: "India",
  current_state: "Tamil Nadu",
  current_city: "Chennai",
  qualification: "B.Com",
  occupation: "Teacher",
  about: "Warm family, values education and kindness in equal measure for a life together.".padEnd(80, "."),
  prefer_not_community: true,
  subject_mobile: "9876543210",
  religion_id: "c3d4e5f6-a1b2-4c3d-8e9f-0123456789ab",
  birth_time: "06:30",
  birth_city: "Chennai",
};

/** Mirrors browse-profile-view: target may keep details public, but incomplete viewers still redact. */
function revealOppositeDetails(args: {
  own: boolean;
  needComplete: boolean;
  needPlan: boolean;
  targetHideDetailsUntilAccept: boolean | null;
  accepted: boolean;
}) {
  if (args.own) return true;
  if (otherProfileLocked({
    own: false,
    needComplete: args.needComplete,
    needPlan: args.needPlan,
  })) {
    return false;
  }
  return detailsVisible({
    hideUntilAccept: args.targetHideDetailsUntilAccept,
    accepted: args.accepted,
  });
}

describe("mandatory gates — happy path", () => {
  it("marks a fully filled profile ready for interest and opposite details", () => {
    expect(isProfileComplete(complete)).toBe(true);
    expect(completenessScore(complete).mandatoryPct).toBe(100);
    expect(canInitiateConnect({ isComplete: true, status: "active" })).toBe(true);
    expect(
      otherProfileLocked({ own: false, needComplete: false, needPlan: false }),
    ).toBe(false);
    expect(
      revealOppositeDetails({
        own: false,
        needComplete: false,
        needPlan: false,
        targetHideDetailsUntilAccept: false,
        accepted: false,
      }),
    ).toBe(true);
  });

  it("accepts a complete create/edit form including divorced children count", () => {
    const never = parseProfileForm(formBase, lists);
    expect(never.ok).toBe(true);

    const divorced = parseProfileForm(
      { ...formBase, marital_status: "divorced", children_count: 2 },
      lists,
    );
    expect(divorced.ok).toBe(true);
    if (divorced.ok) expect(divorced.data.children_count).toBe(2);

    const widow = parseProfileForm(
      { ...formBase, marital_status: "widowed", children_count: 0 },
      lists,
    );
    expect(widow.ok).toBe(true);
  });

  it("lets an incomplete member reply on an inbound thread only", () => {
    expect(
      canReplyOnInboundThread({ isComplete: false, isInboundThread: true }),
    ).toBe(true);
  });
});

describe("mandatory gates — unhappy path", () => {
  it("blocks interest when must-haves are missing or the listing is not active", () => {
    expect(isProfileComplete({ ...complete, hasApprovedPhoto: false })).toBe(false);
    expect(isProfileComplete({ ...complete, occupation: "" })).toBe(false);
    expect(canInitiateConnect({ isComplete: false, status: "active" })).toBe(false);
    expect(canInitiateConnect({ isComplete: true, status: "draft" })).toBe(false);
    expect(canInitiateConnect({ isComplete: true, status: "on_hold" })).toBe(false);
    expect(canInitiateConnect({ isComplete: true, status: "pending_review" })).toBe(false);
  });

  it("locks opposite biodata while the viewer still owes mandatory fields or a plan", () => {
    expect(otherProfileLocked({ own: false, needComplete: true })).toBe(true);
    expect(otherProfileLocked({ own: false, needPlan: true })).toBe(true);
    expect(
      revealOppositeDetails({
        own: false,
        needComplete: true,
        needPlan: false,
        targetHideDetailsUntilAccept: false,
        accepted: false,
      }),
    ).toBe(false);
    expect(
      revealOppositeDetails({
        own: false,
        needComplete: false,
        needPlan: true,
        targetHideDetailsUntilAccept: false,
        accepted: false,
      }),
    ).toBe(false);
  });

  it("keeps details locked even when the other family left details public", () => {
    expect(
      detailsVisible({ hideUntilAccept: false, accepted: false }),
    ).toBe(true);
    expect(
      revealOppositeDetails({
        own: false,
        needComplete: true,
        needPlan: false,
        targetHideDetailsUntilAccept: false,
        accepted: false,
      }),
    ).toBe(false);
  });

  it("rejects create/edit when divorced/widowed omit children count", () => {
    expect(
      parseProfileForm({ ...formBase, marital_status: "divorced" }, lists).ok,
    ).toBe(false);
    expect(
      parseProfileForm({ ...formBase, marital_status: "widowed" }, lists).ok,
    ).toBe(false);
    expect(
      parseProfileForm(
        { ...formBase, marital_status: "divorced", children_count: -1 },
        lists,
      ).ok,
    ).toBe(false);
  });

  it("still allows a sparse draft save, but not outbound connect", () => {
    const draft = parseProfileForm(
      {
        creator_relationship: "self",
        profile_type: "vara",
        subject_full_name: "Arjun Rao",
        date_of_birth: "1995-06-12",
        qualification: "",
        occupation: "",
        subject_mobile: "",
      },
      lists,
      undefined,
      true,
    );
    expect(draft.ok).toBe(true);
    expect(canInitiateConnect({ isComplete: false, status: "draft" })).toBe(false);
    expect(
      canReplyOnInboundThread({ isComplete: false, isInboundThread: false }),
    ).toBe(false);
  });
});
