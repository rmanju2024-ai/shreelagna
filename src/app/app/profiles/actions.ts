"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { loadMemberGate, requireMemberGate } from "@/lib/auth/member-gate";
import { findOwnProfile, listOwnProfiles } from "@/lib/profile/own-profile";
import { canAddProfile } from "@/lib/profile/caps";
import { isUniqueViolation, missingPayloadColumn, saveErrorMessage } from "@/lib/profile/db-errors";
import { consumePendingMobileVerification } from "@/app/app/profiles/otp-actions";
import { findProfileUsingMobile, MOBILE_IN_USE } from "@/lib/profile/mobile-unique";
import { displayFirstName, toDbCreatorRelationship } from "@/lib/profile/options";
import {
  applyDraftIdentity,
  defaultProfileName,
  googleAccountName,
  isStarterProfileName,
  pickReusableCreateDraft,
  surnameFromFullName,
} from "@/lib/profile/draft-name";
import { isMandatoryReadyFromRecord, nextReviewStatus, smsOtpRequiredFromEnv } from "@/lib/profile/completeness";
import { loadHouseReady, viewerEmailVerified } from "@/lib/profile/house-ready";
import { formList } from "@/lib/profile/multi-values";
import { loadFormLists } from "@/lib/profile/load-form-lists";
import { ABOUT_MAX, ABOUT_MIN, FAMILY_NOTE_MAX, aboutPlainText } from "@/lib/profile/about-html";
import { contactViewedCopy, interestReceivedCopy, interestSentCopy, profileShortlistedCopy } from "@/lib/match/alert-copy";
import { contactMayRelease, parseContactReleaseMode } from "@/lib/match/profile-settings";
import { isListedProfileStatus, matchingToolsLocked } from "@/lib/profile/visibility";
import { profileSwitchReturnPath } from "@/lib/profile/switch-return";
import { requireWorkingProfile, resolveWorkingProfile } from "@/lib/profile/working-profile";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { contactRevealPlanError } from "@/lib/match/contact-access";
import { canSendInterest, effectiveInterestStatus, openInterestBlocksSend } from "@/lib/match/interest-status";
import { joinParentTags } from "@/lib/profile/parent-line";
import { parseProfileForm } from "@/lib/validation/profile";
import {
  clampWizardStep,
  isProfileEditSection,
  isProfileEditTarget,
  pickSectionRecord,
  SECTION_FORM_KEYS,
} from "@/lib/profile/sections";
import { buildProfileSaveRow, pickSaveRow } from "@/lib/profile/save-payload";
import { canEditMemberProfile, isStaffRole } from "@/lib/desk/access";
import { homeAfterDeleteHref } from "@/lib/profile/delete-confirmation";
import { performOwnProfileDelete } from "@/lib/profile/delete-own-profile";
import { contentFlags, MEMBER_CONTACT_WARNING } from "@/lib/moderation/content-flags";
import { writeAudit } from "@/lib/desk/audit";
import { refreshDesk } from "@/lib/desk/refresh";
import { profileFieldChanges } from "@/lib/profile/change-log";
import { recordAndDeliverNotice } from "@/lib/notify/house-notice";
import { revalidateInboxBadges } from "@/lib/notices/revalidate-inbox-badges";
import { digitsOnly } from "@/lib/notify/phone";
import { loadInterestQuota, loadMembership } from "@/lib/membership/load";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { restInsertProfile } from "@/lib/supabase/user-rest";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidateBrowsePeer } from "@/lib/match/revalidate-browse-peer";
import { shouldNotifyShortlistOwner } from "@/lib/match/shortlist-notify";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";

function deskPeopleEditReturn(formData: FormData, profileId: string, extra: Record<string, string | undefined>) {
  const next = String(formData.get("next") ?? "").trim();
  if (!next.startsWith("/desk/")) return null;
  const path = next.split("?")[0] || "/desk/people";
  const params = new URLSearchParams(next.includes("?") ? next.slice(next.indexOf("?") + 1) : "");
  params.set("open", profileId);
  params.set("peek", "edit");
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return `${path}?${params.toString()}`;
}

async function requireMember() {
  return requireMemberGate("/app");
}

/** Soft auth for interactive client actions — never bounce the browser to /login. */
async function requireMemberSoft() {
  const gate = await loadMemberGate();
  return gate.ok ? gate : null;
}

async function loadEditableProfile(
  supabase: SupabaseClient,
  me: { id: string; role?: string | null },
  profileId: string,
) {
  // Server key: the member session cannot read subject_mobile. Ownership is checked right below.
  const { data } = await (createServiceClient() ?? supabase).from("profiles").select("*").eq("id", profileId).maybeSingle();
  if (!data) return null;
  if (data.created_by === me.id) {
    // Marriage-fixed / Closed member profiles stay view-only; desk can still edit.
    if (matchingToolsLocked(data.status) && !isStaffRole(me.role)) return null;
    return data;
  }
  if (!isStaffRole(me.role)) return null;
  const { data: owner } = await supabase.from("app_users").select("role").eq("id", data.created_by).maybeSingle();
  if (!canEditMemberProfile(me, { id: data.created_by, role: owner?.role })) return null;
  return data;
}

async function recordSaveError(error: { message?: string; code?: string; details?: string; hint?: string } | null) {
  try {
    await writeFile(
      path.join(process.cwd(), ".next", "save-last-error.json"),
      JSON.stringify(
        {
          at: new Date().toISOString(),
          code: error?.code ?? null,
          message: error?.message ?? null,
          details: error?.details ?? null,
          hint: error?.hint ?? null,
        },
        null,
        2,
      ),
    );
  } catch {
    /* ignore */
  }
}

async function writeCompleteness(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profileId: string,
  emailOtpVerified: boolean,
  opts?: { contentChanged?: boolean; actorUserId?: string | null; actorRole?: string | null; keepHidden?: boolean },
) {
  const { data: photos } = await supabase
    .from("media")
    .select("id")
    .eq("profile_id", profileId)
    .eq("kind", "photo")
    .neq("status", "rejected")
    .limit(1);

  const { data: intros } = await supabase
    .from("media")
    .select("kind")
    .eq("profile_id", profileId)
    .in("kind", ["video", "audio"])
    .neq("status", "rejected");

  const { data: saved } = await (createServiceClient() ?? supabase).from("profiles").select("*").eq("id", profileId).maybeSingle();

  if (!saved) return;
  const complete = isMandatoryReadyFromRecord(saved as Record<string, unknown>, {
    hasApprovedPhoto: Boolean(photos?.length),
    hasVideo: Boolean(intros?.some((row) => row.kind === "video")),
    hasAudio: Boolean(intros?.some((row) => row.kind === "audio")),
    emailOtpVerified,
    smsOtpRequired: smsOtpRequiredFromEnv(),
  });
  const previous = typeof saved.status === "string" ? saved.status : null;
  let status = opts?.keepHidden ? "hidden" : nextReviewStatus(previous, complete, opts);
  // Desk go-live approves pending media. Member saves must not leave a profile Live
  // without that staff step (Discover still lists pending_review).
  if (status === "active" && !opts?.keepHidden) {
    const { data: approvedPhotos } = await supabase
      .from("media")
      .select("id")
      .eq("profile_id", profileId)
      .eq("kind", "photo")
      .eq("status", "approved")
      .limit(1);
    if (!approvedPhotos?.length) {
      status = complete ? "pending_review" : "draft";
    }
  }
  await supabase
    .from("profiles")
    .update({
      is_complete: complete,
      status,
    })
    .eq("id", profileId);
  if (status !== previous && (status === "pending_review" || status === "draft")) {
    await writeAudit({
      actorUserId: opts?.actorUserId,
      actorRole: opts?.actorRole,
      action: status === "pending_review" ? "profile.submit" : "profile.status",
      entityType: "profile",
      entityId: profileId,
      metadata: { status, from: previous ?? "new" },
    });
  }
}

function memberCodeMeta(row: Record<string, unknown>) {
  return {
    profileType: typeof row.profile_type === "string" ? row.profile_type : null,
    nativeState: typeof row.native_state === "string" ? row.native_state : null,
    currentState: typeof row.current_state === "string" ? row.current_state : null,
    nativeCountry: typeof row.native_country === "string" ? row.native_country : null,
    currentCountry: typeof row.current_country === "string" ? row.current_country : null,
  };
}

async function insertOwnProfile(
  supabase: Awaited<ReturnType<typeof createClient>>,
  payload: Record<string, unknown>,
  userId: string,
  accessToken?: string,
): Promise<{ id: string | null; error: { message?: string; code?: string; details?: string; hint?: string } | null }> {
  let current: Record<string, unknown> = { ...payload };
  let lastError: { message?: string; code?: string; details?: string; hint?: string } | null = null;
  const attempts = Math.min(12, Math.max(4, Object.keys(current).length));
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let id: string | null = null;
    let error: { message?: string; code?: string; details?: string; hint?: string } | null = null;

    if (accessToken) {
      const viaRest = await restInsertProfile(accessToken, current);
      id = viaRest.id;
      error = viaRest.error;
    } else {
      const viaClient = await supabase.from("profiles").insert(current).select("id").maybeSingle();
      id = viaClient.data?.id ?? null;
      error = viaClient.error;
    }

    if (id) return { id, error: null };
    if (!error) {
      const row = await findOwnProfile(supabase, userId);
      return { id: row?.id ?? null, error: null };
    }
    lastError = error;

    const missing = missingPayloadColumn(error, current);
    if (missing) {
      delete current[missing];
      continue;
    }
    const hay = `${error.code ?? ""} ${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
    if (hay.includes("member_code") && (hay.includes("null") || hay.includes("not-null") || hay.includes("not null"))) {
      const { allocateMemberCode } = await import("@/lib/profile/member-code");
      current = { ...current, member_code: allocateMemberCode(memberCodeMeta(current)) };
      continue;
    }
    if (isUniqueViolation(error) && hay.includes("member_code")) {
      const { allocateMemberCode } = await import("@/lib/profile/member-code");
      current = { ...current, member_code: allocateMemberCode(memberCodeMeta(current)) };
      continue;
    }
    if (isUniqueViolation(error) || error.code === "PGRST116" || hay.includes("0 rows")) {
      const row = await findOwnProfile(supabase, userId);
      if (row?.id) return { id: row.id, error: null };
    }
    await recordSaveError(error);
    return { id: null, error };
  }
  await recordSaveError(lastError);
  return { id: null, error: lastError ?? { message: "Could not save the profile." } };
}

export async function saveProfile(formData: FormData) {
  const { supabase, me, user, accessToken, usingService } = await requireMember();
  const lists = await loadFormLists();
  const sectionRaw = String(formData.get("section") ?? "");
  const section = isProfileEditSection(sectionRaw) ? sectionRaw : undefined;
  const bounceId = String(formData.get("id") ?? "");
  const saveIntent = String(formData.get("save_intent") ?? "");
  const wizardStep = Number(formData.get("wizard_step") ?? 1);
  const saveDraft = !section && (saveIntent === "draft" || saveIntent === "step");

  const raw: Record<string, unknown> = {
    id: bounceId,
    creator_relationship: String(formData.get("creator_relationship") ?? ""),
    profile_type: String(formData.get("profile_type") ?? ""),
    subject_full_name: String(formData.get("subject_full_name") ?? ""),
    surname: String(formData.get("surname") ?? ""),
    date_of_birth: String(formData.get("date_of_birth") ?? ""),
    birth_time: String(formData.get("birth_time") ?? ""),
    mother_tongue: String(formData.get("mother_tongue") ?? "") || undefined,
    height_cm: formData.get("height_cm"),
    marital_status: String(formData.get("marital_status") ?? ""),
    children_count: formData.get("children_count"),
    diet: String(formData.get("diet") ?? "") || undefined,
    native_country: String(formData.get("native_country") ?? ""),
    native_state: String(formData.get("native_state") ?? "") || undefined,
    native_city: String(formData.get("native_city") ?? ""),
    current_city: String(formData.get("current_city") ?? ""),
    current_state: String(formData.get("current_state") ?? "") || undefined,
    qualification: String(formData.get("qualification") ?? ""),
    occupation: String(formData.get("occupation") ?? ""),
    employed_in: String(formData.get("employed_in") ?? ""),
    income_band: String(formData.get("income_band") ?? ""),
    employer_name: String(formData.get("employer_name") ?? ""),
    settle_abroad: String(formData.get("settle_abroad") ?? ""),
    future_ambition: String(formData.get("future_ambition") ?? ""),
    family_type: String(formData.get("family_type") ?? ""),
    birth_city: String(formData.get("birth_city") ?? ""),
    living_arrangement: String(formData.get("living_arrangement") ?? ""),
    college_name: String(formData.get("college_name") ?? ""),
    hobbies: String(formData.get("hobbies") ?? ""),
    brothers_count: formData.get("brothers_count"),
    brothers_married_count: formData.get("brothers_married_count"),
    sisters_count: formData.get("sisters_count"),
    sisters_married_count: formData.get("sisters_married_count"),
    father_name: String(formData.get("father_name") ?? ""),
    father_occupation: joinParentTags(formData.getAll("father_occupation")),
    mother_name: String(formData.get("mother_name") ?? ""),
    mother_occupation: joinParentTags(formData.getAll("mother_occupation")),
    siblings_note: aboutPlainText(String(formData.get("siblings_note") ?? "")).slice(0, FAMILY_NOTE_MAX),
    family_status: String(formData.get("family_status") ?? ""),
    family_location: String(formData.get("family_location") ?? ""),
    physical_status: String(formData.get("physical_status") ?? ""),
    health_notes: String(formData.get("health_notes") ?? ""),
    sub_community: String(formData.get("sub_community") ?? ""),
    blood_group: String(formData.get("blood_group") ?? ""),
    grew_up_in: String(formData.get("grew_up_in") ?? ""),
    gotra: String(formData.get("gotra") ?? ""),
    rashi: String(formData.get("rashi") ?? ""),
    lagna: String(formData.get("lagna") ?? ""),
    nakshatra: String(formData.get("nakshatra") ?? ""),
    nakshatra_pada: String(formData.get("nakshatra_pada") ?? ""),
    gana: String(formData.get("gana") ?? ""),
    yoni_animal: String(formData.get("yoni_animal") ?? ""),
    manglik: String(formData.get("manglik") ?? ""),
    citizenship: String(formData.get("citizenship") ?? ""),
    current_country: String(formData.get("current_country") ?? ""),
    hobby_list: formList(formData, "hobby_list"),
    pref_age_min: formData.get("pref_age_min"),
    pref_age_max: formData.get("pref_age_max"),
    pref_maritals: formList(formData, "pref_maritals"),
    pref_educations: formList(formData, "pref_educations"),
    pref_occupations: formList(formData, "pref_occupations"),
    pref_countries: formList(formData, "pref_countries"),
    pref_notes: String(formData.get("pref_notes") ?? ""),
    known_languages: formList(formData, "known_languages"),
    pref_tongues: formList(formData, "pref_tongues"),
    pref_religions: formList(formData, "pref_religions"),
    pref_communities: formList(formData, "pref_communities"),
    pref_states: formList(formData, "pref_states"),
    pref_cities: formList(formData, "pref_cities"),
    pref_height_min: formData.get("pref_height_min"),
    pref_height_max: formData.get("pref_height_max"),
    pref_diets: formList(formData, "pref_diets"),
    pref_incomes: formList(formData, "pref_incomes"),
    pref_employed: formList(formData, "pref_employed"),
    pref_managed: formList(formData, "pref_managed"),
    pref_horoscope: String(formData.get("pref_horoscope") ?? ""),
    about: String(formData.get("about") ?? ""),
    religion_id: String(formData.get("religion_id") ?? ""),
    community_id: String(formData.get("community_id") ?? ""),
    prefer_not_community: false,
    subject_mobile: String(formData.get("subject_mobile") ?? "").replace(/\s+/g, ""),
  };

  let priorStatusForParse: string | null = null;
  let identityEmail = me.email ?? user.email;
  let identityDisplay = me.display_name;
  let identityGoogle = googleAccountName(user.user_metadata);
  let storedName: string | null = null;
  let storedSurname: string | null = null;
  if (bounceId) {
    const { data: statusRow } = await supabase
      .from("profiles")
      .select("status, subject_full_name, surname, created_by")
      .eq("id", bounceId)
      .maybeSingle();
    priorStatusForParse = typeof statusRow?.status === "string" ? statusRow.status : null;
    storedName = typeof statusRow?.subject_full_name === "string" ? statusRow.subject_full_name : null;
    storedSurname = typeof statusRow?.surname === "string" ? statusRow.surname : null;
    const ownerId = typeof statusRow?.created_by === "string" ? statusRow.created_by : "";
    if (ownerId && ownerId !== me.id) {
      identityGoogle = "";
      const { data: owner } = await supabase
        .from("app_users")
        .select("email, display_name")
        .eq("id", ownerId)
        .maybeSingle();
      if (owner?.email) identityEmail = owner.email;
      if (owner?.display_name) identityDisplay = owner.display_name;
    }
  }
  applyDraftIdentity(raw, {
    storedName,
    storedSurname,
    email: identityEmail,
    displayName: identityDisplay,
    googleName: identityGoogle,
  });
  const parsed = parseProfileForm(
    section ? pickSectionRecord(raw, SECTION_FORM_KEYS[section]) : raw,
    lists,
    section,
    saveDraft || priorStatusForParse === "draft",
  );

  if (!parsed.ok) {
    const desk = bounceId
      ? deskPeopleEditReturn(formData, bounceId, {
          error: parsed.error,
          section,
        })
      : null;
    if (desk) redirect(desk);
    if (saveDraft || formData.get("wizard_step")) {
      const step = clampWizardStep(wizardStep);
      const id = bounceId ? `&draft=${bounceId}` : "";
      redirect(`/app/profiles/new?step=${step}${id}&error=${encodeURIComponent(parsed.error)}`);
    }
    const path = bounceId ? `/app/profiles/${bounceId}` : "/app/profiles/new";
    const extra = bounceId && section ? `&edit=1&section=${section}` : bounceId ? "&edit=1" : "";
    redirect(`${path}?error=${encodeURIComponent(parsed.error)}${extra}`);
  }

  const editingId = bounceId || parsed.data.id || null;
  const familyCreation = !editingId && (parsed.data.creator_relationship ?? "self") !== "self";
  if (familyCreation && formData.get("family_consent") !== "confirmed") {
    redirect(`/app/profiles/new?error=${encodeURIComponent("Confirm the adult bride or groom’s permission before saving their profile.")}`);
  }
  const memberCode = String(formData.get("member_code") ?? "").trim();
  let houseEdit = false;
  let target: {
    id: string;
    created_by?: string;
    creator_relationship?: string | null;
    profile_type?: string | null;
    member_code?: string | null;
  } | null = null;
  let ownerId = me.id;
  let prior: Record<string, unknown> = {};
  let ownedBeforeCreate = 0;

  if (editingId) {
    const { data: row } = await (createServiceClient() ?? supabase)
      .from("profiles")
      .select("*")
      .eq("id", editingId)
      .maybeSingle();
    if (!row) redirect(isStaffRole(me.role) ? "/desk/profiles" : "/");
    prior = row as Record<string, unknown>;
    if (row.created_by === me.id) {
      target = row;
      if (matchingToolsLocked(row.status)) {
        redirect(`/app/profiles/${row.id}`);
      }
      if (memberCode && row.member_code && memberCode !== row.member_code) {
        redirect(`/app/profiles/${row.id}?error=${encodeURIComponent("This profile belongs to another member ID.")}&edit=1`);
      }
    } else if (isStaffRole(me.role)) {
      const { data: owner } = await supabase.from("app_users").select("id, role").eq("id", row.created_by).maybeSingle();
      if (!canEditMemberProfile(me, { id: row.created_by, role: owner?.role })) {
        redirect("/desk/profiles");
      }
      houseEdit = true;
      target = row;
      ownerId = row.created_by;
    } else {
      redirect("/");
    }
  } else {
    const listed = await listOwnProfiles(supabase, me.id);
    ownedBeforeCreate = listed.length;
    if (!canAddProfile(listed.length)) {
      redirect(listed[0]?.id ? `/app/profiles/${listed[0].id}` : "/");
    }
  }

  const fullPayload = buildProfileSaveRow(parsed.data, {
    createdBy: ownerId,
    creatorRelationship:
      editingId && target && typeof target.creator_relationship === "string" && target.creator_relationship
        ? target.creator_relationship
        : toDbCreatorRelationship(parsed.data.creator_relationship ?? "self"),
    profileType:
      editingId && target && "profile_type" in target && (target.profile_type === "vadhu" || target.profile_type === "vara")
        ? target.profile_type
        : parsed.data.profile_type === "vara"
          ? "vara"
          : "vadhu",
  });
  const payload = pickSaveRow(fullPayload, section, Boolean(editingId));
  if (saveDraft) payload.status = "draft";

  const bounceSave = (error: string): never => {
    const desk = bounceId
      ? deskPeopleEditReturn(formData, bounceId, { error, section })
      : null;
    if (desk) redirect(desk);
    if (saveDraft || formData.get("wizard_step")) {
      const step = clampWizardStep(wizardStep);
      const kept = bounceId || editingId || "";
      const id = kept ? `draft=${kept}&` : "";
      redirect(`/app/profiles/new?${id}step=${step}&error=${encodeURIComponent(error)}`);
    }
    const path = bounceId ? `/app/profiles/${bounceId}` : "/app/profiles/new";
    const extra = bounceId && section ? `&edit=1&section=${section}` : bounceId ? "&edit=1" : "";
    redirect(`${path}?error=${encodeURIComponent(error)}${extra}`);
  };

  let profileId = editingId;
  if (typeof payload.subject_mobile === "string" && payload.subject_mobile) {
    const holder = await findProfileUsingMobile(supabase, payload.subject_mobile, editingId);
    if (holder) bounceSave(MOBILE_IN_USE);
    if (await consumePendingMobileVerification(supabase, me.id, payload.subject_mobile)) {
      payload.phone_otp_verified_at = new Date().toISOString();
    }
  }
  if (editingId && typeof payload.subject_mobile === "string") {
    const { data: currentMobile } = await (createServiceClient() ?? supabase)
      .from("profiles")
      .select("subject_mobile")
      .eq("id", editingId)
      .maybeSingle();
    if (digitsOnly(currentMobile?.subject_mobile) !== digitsOnly(payload.subject_mobile)) {
      payload.phone_otp_verified_at = null;
    }
  }
  if (editingId) {
    const current: Record<string, unknown> = { ...payload };
    let saved = false;
    let lastError: { message?: string; code?: string; details?: string; hint?: string } | null = null;
    const attempts = Math.min(12, Math.max(4, Object.keys(current).length));
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      let update = supabase.from("profiles").update(current).eq("id", editingId);
      if (!houseEdit) {
        update = update.eq("created_by", me.id);
        if (target && typeof target.member_code === "string" && target.member_code) {
          update = update.eq("member_code", target.member_code);
        }
      }
      const { error } = await update;
      if (!error) {
        saved = true;
        break;
      }
      lastError = error;
      const missing = missingPayloadColumn(error, current);
      if (missing) {
        delete current[missing];
        continue;
      }
      await recordSaveError(error);
      bounceSave(saveErrorMessage(error));
    }
    if (!saved) {
      await recordSaveError(lastError);
      bounceSave(saveErrorMessage(lastError));
    }
    const changes = profileFieldChanges(prior, current);
    if (changes.length) {
      await writeAudit({
        actorUserId: me.id,
        actorRole: me.role,
        action: "profile.change",
        entityType: "profile",
        entityId: editingId,
        metadata: { by: houseEdit ? "staff" : "member", changes },
      });
    }
  } else {
    if (isStaffRole(me.role)) {
      redirect("/app/profiles/new?error=" + encodeURIComponent("A staff or admin login cannot create a profile. Use a separate member Google account."));
    }
    const { allocateMemberCode } = await import("@/lib/profile/member-code");
    const inserted = await insertOwnProfile(
      supabase,
      { ...payload, member_code: allocateMemberCode(memberCodeMeta(payload)) },
      me.id,
      usingService ? undefined : accessToken,
    );
    if (!inserted.id) {
      const after = await listOwnProfiles(supabase, me.id);
      if (after.length > ownedBeforeCreate) {
        const created = after[after.length - 1];
        if (created?.id) redirect(`/app/profiles/${created.id}`);
      }
      redirect(
        `/app/profiles/new?step=${Number.isFinite(wizardStep) ? wizardStep : 1}&error=${encodeURIComponent(saveErrorMessage(inserted.error))}`,
      );
    }
    profileId = inserted.id;
  }

  const priorStatus = typeof prior.status === "string" ? prior.status : null;
  await writeCompleteness(supabase, profileId!, Boolean(me.email_otp_verified_at), {
    contentChanged:
      !houseEdit &&
      (section === "about" || !editingId || priorStatus === "draft" || priorStatus === "pending_review"),
    actorUserId: me.id,
    actorRole: me.role,
    keepHidden: !houseEdit && isStaffRole(me.role),
  });
  if (!editingId && profileId) {
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "profile.create",
      entityType: "profile",
      entityId: profileId,
      ...(familyCreation ? { metadata: { family_consent_attested: true } } : {}),
    });
  }

  if (!houseEdit && me.active_profile_id !== profileId) {
    await supabase.from("app_users").update({ active_profile_id: profileId }).eq("id", me.id);
  }
  if (houseEdit && profileId) {
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "profile.edit",
      entityType: "profile",
      entityId: profileId,
      metadata: { section: section ?? "full" },
    });
  }

  if (saveIntent === "step" || saveIntent === "draft") {
    const step = clampWizardStep(wizardStep);
    const next = saveIntent === "step" ? clampWizardStep(step + 1) : step;
    revalidatePath("/app/profiles/new");
    redirect(`/app/profiles/new?draft=${profileId}&step=${next}${saveIntent === "draft" ? "&saved=1" : ""}`);
  }

  revalidatePath(`/app/profiles/${profileId}`);
  // Chat must pick up pending_review / draft locks immediately (no stale composer).
  revalidatePath("/app/chat");
  revalidatePath("/app/chat", "layout");
  revalidatePath("/browse");
  if (houseEdit) {
    refreshDesk(["/desk/profiles", "/desk/people", "/desk/audit", `/app/profiles/${profileId}`]);
  } else {
    revalidatePath("/desk/profiles");
    revalidatePath("/desk/people");
  }
  const gotoRaw = String(formData.get("next_section") ?? "");
  const landOn = section && saveIntent === "next" && isProfileEditTarget(gotoRaw) ? gotoRaw : section;
  const desk = profileId
    ? deskPeopleEditReturn(formData, profileId, { saved: "1", section: landOn, error: undefined })
    : null;
  if (desk) redirect(desk);
  // Create / full save: open My Profile view. Section edits stay on the edit chapter (or move on with Save & Next).
  if (section && landOn) {
    const stay = new URLSearchParams({ edit: "1", saved: "1", section: landOn });
    redirect(`/app/profiles/${profileId}?${stay.toString()}`);
  }
  redirect(`/app/profiles/${profileId}`);
}

export async function setActiveProfile(formData: FormData) {
  // Fast path: JWT claims (no getUser round trip) + one layout revalidate.
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  if (isStaffRole(me.role)) redirect("/");
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/app");
  const dest = profileSwitchReturnPath(String(formData.get("next") ?? "").trim(), "/browse");
  if (me.active_profile_id === id) redirect(dest);
  const { data } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", id)
    .eq("created_by", me.id)
    .maybeSingle();
  if (!data) redirect("/app");
  const { error } = await supabase.from("app_users").update({ active_profile_id: id }).eq("id", me.id);
  if (error) redirect("/app");
  // Root layout owns Acting as — one bust refreshes /app and /browse trees.
  revalidatePath("/", "layout");
  redirect(dest);
}

export async function deleteOwnProfile(
  _previousState: { ok: boolean; error?: string; switchedTo?: string },
  formData: FormData,
): Promise<{ ok: true; switchedTo?: string } | { ok: false; error: string }> {
  const result = await performOwnProfileDelete(formData);
  if (!result.ok) return result;
  redirect(homeAfterDeleteHref(result.switchedTo));
}

export async function saveShortlist(profileId: string, want: boolean): Promise<{ ok: boolean; on: boolean }> {
  const { supabase, me } = await requireMember();
  if (!profileId || !me.active_profile_id || profileId === me.active_profile_id) return { ok: false, on: false };
  const db = createServiceClient() ?? supabase;
  if (want) {
    const { data: mine } = await db.from("profiles").select("status").eq("id", me.active_profile_id).maybeSingle();
    if (matchingToolsLocked(mine?.status)) return { ok: false, on: false };
  }
  const { data: existing } = await db
    .from("profile_shortlists")
    .select("owner_profile_id")
    .eq("owner_profile_id", me.active_profile_id)
    .eq("shortlisted_profile_id", profileId)
    .maybeSingle();
  const on = Boolean(existing);
  if (want === on) return { ok: true, on };
  const result = want
    ? await db.from("profile_shortlists").insert({ owner_profile_id: me.active_profile_id, shortlisted_profile_id: profileId })
    : await db.from("profile_shortlists").delete().eq("owner_profile_id", me.active_profile_id).eq("shortlisted_profile_id", profileId);
  if (result.error) return { ok: false, on };
  revalidatePath("/app/shortlist");
  if (want) {
    const viewerId = me.active_profile_id;
    // Write the alert in-request (not after()) so the shortlisted member actually gets it.
    const [{ data: target }, { data: mine }, blocked] = await Promise.all([
      db.from("profiles").select("id, status, created_by").eq("id", profileId).maybeSingle(),
      db.from("profiles").select("subject_full_name").eq("id", viewerId).maybeSingle(),
      loadBlockedProfileIds(db, [viewerId, profileId]),
    ]);
    const ownerId = typeof target?.created_by === "string" ? target.created_by : "";
    if (
      shouldNotifyShortlistOwner({
        ownerUserId: ownerId,
        targetStatus: typeof target?.status === "string" ? target.status : null,
        blocked: blocked.has(profileId) || blocked.has(viewerId),
      })
    ) {
      const viewerName = displayFirstName(
        typeof mine?.subject_full_name === "string" ? mine.subject_full_name : "A member",
      );
      const copy = profileShortlistedCopy(viewerName);
      await recordAndDeliverNotice(db, {
        userId: ownerId,
        kind: copy.kind,
        title: copy.title,
        body: copy.body,
        href: `/browse/${viewerId}`,
        matchProfileId: viewerId,
        forProfileId: profileId,
      });
      revalidateInboxBadges();
    }
  }
  return { ok: true, on: want };
}

export async function toggleShortlist(formData: FormData) {
  const profileId = String(formData.get("profile_id") ?? "");
  const returnTo = String(formData.get("return_to") ?? "/browse");
  const flag = (code: string) => `${returnTo}${returnTo.includes("?") ? "&" : "?"}safety=${code}`;
  const { supabase, me } = await requireMember();
  if (!profileId || !me.active_profile_id || profileId === me.active_profile_id) redirect("/browse");
  const db = createServiceClient() ?? supabase;
  const { data: existing } = await db
    .from("profile_shortlists")
    .select("owner_profile_id")
    .eq("owner_profile_id", me.active_profile_id)
    .eq("shortlisted_profile_id", profileId)
    .maybeSingle();
  const result = await saveShortlist(profileId, !existing);
  if (!result.ok) redirect(flag("shortlist_error"));
  redirect(flag(result.on ? "shortlisted" : "unshortlisted"));
}

export async function sendInterest(formData: FormData): Promise<{
  ok: boolean;
  interestId?: string | null;
  error?: string;
  used?: number;
  left?: number | null;
  limit?: number | null;
  dailyLeft?: number | null;
}> {
  const gate = await requireMemberSoft();
  if (!gate) return { ok: false, error: "auth" };
  const { supabase, me } = gate;
  const toId = String(formData.get("to_profile_id") ?? "");
  const working = await resolveWorkingProfile(supabase, me);
  if (!toId || !working.ok) return { ok: false, error: "need_profile" };

  const mine = await loadHouseReady(supabase, working.id, viewerEmailVerified(me));

  if (!mine?.ready || mine.status !== "active") return { ok: false, error: "incomplete" };
  if (!mine.phoneVerified) return { ok: false, error: "mobile" };
  if (!canSendInterest(mine.id, toId)) return { ok: false, error: "self" };

  const access = await loadMembership(supabase, me, { id: mine.id });
  if (!access.live) return { ok: false, error: "plan" };
  const [quota, alreadyView] = await Promise.all([
    loadInterestQuota(supabase, me, access, [mine.id]),
    supabase.from("contact_views").select("id").eq("viewer_profile_id", mine.id).eq("viewed_profile_id", toId).maybeSingle(),
  ]);
  const alreadyCounted = Boolean(alreadyView.data) || quota.touchedIds.includes(toId);
  if (!alreadyCounted && !quota.canSend) {
    return { ok: false, error: quota.dailyLeft === 0 && quota.left !== 0 ? "daily" : "quota" };
  }

  let { data: target } = await (createServiceClient() ?? supabase)
    .from("profiles")
    .select("id, status, created_by, subject_full_name, notify_interest, subject_mobile")
    .eq("id", toId)
    .maybeSingle();
  if (!target) {
    const retry = await (createServiceClient() ?? supabase)
      .from("profiles")
      .select("id, status, created_by, subject_full_name, subject_mobile")
      .eq("id", toId)
      .maybeSingle();
    target = retry.data as typeof target;
  }
  // Peers may still send to a listed profile under staff review; owner outbound stays active-only above.
  if (!target || !isListedProfileStatus(target.status)) return { ok: false, error: "unavailable" };

  const { data: existing } = await supabase
    .from("interests")
    .select("id, from_profile_id, to_profile_id, status, created_at")
    .or(
      `and(from_profile_id.eq.${mine.id},to_profile_id.eq.${toId}),and(from_profile_id.eq.${toId},to_profile_id.eq.${mine.id})`,
    )
    .limit(8);
  const open = (existing ?? []).find((row) =>
    openInterestBlocksSend(effectiveInterestStatus(row.status, row.created_at)),
  );
  if (open) {
    revalidateBrowsePeer(toId);
    return { ok: true, interestId: typeof open.id === "string" ? open.id : null };
  }
  const closedIds = (existing ?? [])
    .filter((row) => !openInterestBlocksSend(effectiveInterestStatus(row.status, row.created_at)))
    .map((row) => row.id);
  if (closedIds.length) {
    await supabase.from("interests").delete().in("id", closedIds);
  }

  const inserted = await supabase
    .from("interests")
    .insert({ from_profile_id: mine.id, to_profile_id: toId })
    .select("id")
    .maybeSingle();
  if (inserted.error && !inserted.error.message.toLowerCase().includes("duplicate")) {
    return { ok: false, error: "could_not_send" };
  }
  const interestId = typeof inserted.data?.id === "string" ? inserted.data.id : null;
  const [a, b] = mine.id < toId ? [mine.id, toId] : [toId, mine.id];
  void supabase.from("threads").insert({ profile_a: a, profile_b: b });

  const notices = createServiceClient() ?? supabase;
  const sent = interestSentCopy(displayFirstName(target.subject_full_name ?? "A member"));
  const senderName = displayFirstName(mine.subject_full_name ?? "A member");
  const viewerFirst = displayFirstName(target.subject_full_name ?? "there");
  const copy = interestReceivedCopy(viewerFirst, senderName);
  const ownerId = target.created_by;
  const mobile = typeof target.subject_mobile === "string" ? target.subject_mobile : null;
  // Write notices before revalidate so Alerts / badges refresh with the new rows.
  await Promise.all([
    recordAndDeliverNotice(notices, {
      userId: ownerId,
      kind: copy.kind,
      title: copy.title,
      body: copy.body,
      href: "/app/interests",
      matchProfileId: mine.id,
      forProfileId: toId,
      mobileHint: mobile,
    }),
    recordAndDeliverNotice(notices, {
      userId: me.id,
      kind: sent.kind,
      title: sent.title,
      body: sent.body,
      href: "/app/interests",
      matchProfileId: toId,
      forProfileId: mine.id,
    }),
  ]);
  // Bust Discover peek cache now so reopen does not show "Send request" again.
  revalidateBrowsePeer(toId);
  revalidatePath("/app/alerts");
  revalidatePath("/app/interests");
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "interest.sent",
    entityType: "interest",
    entityId: interestId,
    metadata: { from: mine.id, to: toId },
  });
  const nextUsed = alreadyCounted ? quota.used : quota.used + 1;
  const nextLeft = alreadyCounted || quota.left == null ? quota.left : Math.max(0, quota.left - 1);
  const nextDaily = alreadyCounted || quota.dailyLeft == null ? quota.dailyLeft : Math.max(0, quota.dailyLeft - 1);
  return { ok: true, interestId, used: nextUsed, left: nextLeft, limit: quota.limit, dailyLeft: nextDaily };
}

export async function cancelInterest(formData: FormData): Promise<{ ok: boolean }> {
  const { supabase, me } = await requireMember();
  const toId = String(formData.get("to_profile_id") ?? "");
  const interestKey = String(formData.get("interest_id") ?? "");
  const working = await resolveWorkingProfile(supabase, me);
  if (!toId || !working.ok) return { ok: false };
  const { data: row } = await supabase
    .from("interests")
    .select("id, from_profile_id, to_profile_id, status, created_at")
    .eq("id", interestKey)
    .maybeSingle();
  if (!row || row.from_profile_id !== working.id || row.to_profile_id !== toId) {
    return { ok: false };
  }
  if (effectiveInterestStatus(row.status, row.created_at) !== "pending") {
    return { ok: false };
  }
  await supabase.from("interests").delete().eq("id", row.id);
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "interest.cancelled",
    entityType: "interest",
    entityId: row.id,
    metadata: { from: row.from_profile_id, to: row.to_profile_id },
  });
  revalidateBrowsePeer(toId);
  revalidatePath("/app/interests");
  revalidatePath("/app/alerts");
  return { ok: true };
}

export async function revealContact(toId: string): Promise<{
  ok: boolean;
  mobile?: string;
  email?: string;
  used?: number;
  left?: number | null;
  limit?: number | null;
  dailyLeft?: number | null;
  error?: string;
}> {
  const { supabase, me } = await requireMember();
  const db = createServiceClient() ?? supabase;
  const working = await requireWorkingProfile(supabase, me);
  const mineId = working.id;
  if (!toId || !mineId) return { ok: false, error: "need_profile" };
  const [mine, viewRes, interestRes, targetRes] = await Promise.all([
    loadHouseReady(supabase, mineId, viewerEmailVerified(me)),
    db.from("contact_views").select("id").eq("viewer_profile_id", mineId).eq("viewed_profile_id", toId).maybeSingle(),
    db
      .from("interests")
      .select("id, from_profile_id, to_profile_id, status, created_at")
      .or(
        `and(from_profile_id.eq.${mineId},to_profile_id.eq.${toId}),and(from_profile_id.eq.${toId},to_profile_id.eq.${mineId})`,
      )
      .limit(8),
    db.from("profiles").select("id, status, subject_mobile, created_by, contact_release_mode").eq("id", toId).maybeSingle(),
  ]);
  const target = targetRes.data;
  if (!mine?.ready) return { ok: false, error: "incomplete" };
  if (!mine.phoneVerified) return { ok: false, error: "mobile" };
  if (mine.status !== "active") return { ok: false, error: "review" };
  if (mine.id === toId) return { ok: false, error: "own" };
  if (!target || !isListedProfileStatus(target.status)) return { ok: false, error: "unavailable" };
  const links = interestRes.data ?? [];
  const sentByMe = links.some(
    (row) =>
      row.from_profile_id === mineId &&
      openInterestBlocksSend(effectiveInterestStatus(row.status, row.created_at ?? "")),
  );
  const accepted = links.some((row) => effectiveInterestStatus(row.status, row.created_at ?? "") === "accepted");
  const received = links.some(
    (row) =>
      row.to_profile_id === mineId &&
      openInterestBlocksSend(effectiveInterestStatus(row.status, row.created_at ?? "")),
  );
  const mode = parseContactReleaseMode(target.contact_release_mode);
  if (!contactMayRelease(mode, { sentByMe, accepted, received })) {
    if (mode === "never") return { ok: false, error: "contact_private" };
    if (mode === "accepted_interest") return { ok: false, error: "need_accept" };
    return { ok: false, error: "need_interest" };
  }

  if (!viewRes.data) {
    const access = await loadMembership(supabase, me, { id: mine.id });
    const planError = contactRevealPlanError({
      live: access.live,
      accepted,
      alreadyViewed: false,
    });
    if (planError) return { ok: false, error: planError };
    if (access.live) {
      const quota = await loadInterestQuota(supabase, me, access, [mine.id]);
      if (!quota.canSend && !quota.touchedIds.includes(toId)) {
        return { ok: false, error: quota.dailyLeft === 0 && quota.left !== 0 ? "daily" : "quota" };
      }
    }
  }

  const { data: owner } = await db.from("app_users").select("email").eq("id", target.created_by).maybeSingle();
  const mobile = typeof target.subject_mobile === "string" ? target.subject_mobile.trim() : "";
  const email = typeof owner?.email === "string" ? owner.email.trim() : "";

  if (!viewRes.data) {
    const { error } = await supabase.from("contact_views").upsert(
      { viewer_profile_id: mine.id, viewed_profile_id: toId },
      { onConflict: "viewer_profile_id,viewed_profile_id", ignoreDuplicates: true },
    );
    if (error) return { ok: false, error: "could_not_send" };
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "contact.reveal",
      entityType: "profile",
      entityId: toId,
      metadata: { from: mine.id, to: toId },
    });
    if (me.role !== "admin" && me.role !== "service") {
      const copy = contactViewedCopy(displayFirstName(mine.subject_full_name ?? "A member"));
      const ownerUserId = target.created_by;
      after(async () => {
        await recordAndDeliverNotice(db, {
          userId: ownerUserId,
          kind: copy.kind,
          title: copy.title,
          body: copy.body,
          href: `/browse/${mine.id}`,
          matchProfileId: mine.id,
          forProfileId: toId,
        });
        revalidatePath("/app/alerts");
      });
    }
  }

  return { ok: true, mobile, email };
}

export async function viewContact(formData: FormData) {
  const toId = String(formData.get("to_profile_id") ?? "");
  const result = await revealContact(toId);
  if (!result.ok) {
    if (result.error === "need_profile") redirect("/browse?error=need_profile");
    if (result.error === "incomplete") redirect(`/browse/${toId}?error=incomplete`);
    if (result.error === "review") redirect(`/browse/${toId}?error=review`);
    if (result.error === "plan") redirect(`/browse/${toId}?error=plan`);
    if (result.error === "quota") redirect(`/browse/${toId}?error=quota`);
    if (result.error === "contact_private") redirect(`/browse/${toId}?error=contact_private`);
    if (result.error === "need_interest") redirect(`/browse/${toId}?error=need_interest`);
    if (result.error === "need_accept") redirect(`/browse/${toId}?error=need_accept`);
    if (result.error === "unavailable") redirect("/browse?error=unavailable");
    if (result.error === "could_not_send") redirect(`/browse/${toId}?error=could_not_send`);
    redirect(`/browse/${toId}`);
  }
  redirect(`/browse/${toId}?contact=1`);
}

export async function saveAboutIntro(
  profileId: string,
  about: string,
): Promise<{ ok: true; warning?: string } | { ok: false; error: string }> {
  const { supabase, me } = await requireMember();
  const text = aboutPlainText(about);
  if (text.length < ABOUT_MIN) {
    return { ok: false, error: `Write at least ${ABOUT_MIN} characters.` };
  }
  if (text.length > ABOUT_MAX) {
    return { ok: false, error: `Keep About under ${ABOUT_MAX} characters.` };
  }
  const mine = await loadEditableProfile(supabase, me, profileId);
  if (!mine) return { ok: false, error: "This profile could not be saved just now." };
  const payload: Record<string, unknown> = { about, intro_shown: "about" };
  let { error } = await supabase.from("profiles").update(payload).eq("id", profileId);
  if (error && missingPayloadColumn(error, payload)) {
    delete payload.intro_shown;
    const retry = await supabase.from("profiles").update(payload).eq("id", profileId);
    error = retry.error;
  }
  if (error) return { ok: false, error: saveErrorMessage(error) };
  const aboutChanges = profileFieldChanges(mine as Record<string, unknown>, payload);
  if (aboutChanges.length) {
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "profile.change",
      entityType: "profile",
      entityId: profileId,
      metadata: { by: isStaffRole(me.role) ? "staff" : "member", changes: aboutChanges },
    });
  }
  await writeCompleteness(supabase, profileId, Boolean(me.email_otp_verified_at), {
    contentChanged: !isStaffRole(me.role),
    actorUserId: me.id,
    actorRole: me.role,
  });
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/desk/profiles");
  const flagged = contentFlags(about);
  return {
    ok: true,
    warning: !isStaffRole(me.role) && flagged.length ? MEMBER_CONTACT_WARNING : undefined,
  };
}

export async function saveIntroChoice(
  profileId: string,
  shown: "video" | "audio",
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { supabase, me } = await requireMember();
  const mine = await loadEditableProfile(supabase, me, profileId);
  if (!mine) return { ok: false, error: "This profile could not be saved just now." };
  const { data: clips, error: clipError } = await supabase
    .from("media")
    .select("id")
    .eq("profile_id", profileId)
    .eq("kind", shown)
    .neq("status", "rejected")
    .limit(1);
  if (clipError) return { ok: false, error: "We could not check this introduction just now. Please try again." };
  if (!clips?.length) {
    return {
      ok: false,
      error: shown === "video" ? "Add a video first, then Save." : "Add a voice note first, then Save.",
    };
  }
  const previousShown = mine.intro_shown === "video" || mine.intro_shown === "audio" ? mine.intro_shown : null;
  const { error } = await supabase
    .from("profiles")
    .update({ intro_shown: shown })
    .eq("id", profileId);
  if (!error && previousShown !== shown) {
    await writeAudit({
      actorUserId: me.id,
      actorRole: me.role,
      action: "profile.change",
      entityType: "profile",
      entityId: profileId,
      metadata: {
        by: isStaffRole(me.role) ? "staff" : "member",
        changes: [{ field: "Introduction", from: "—", to: shown === "video" ? "Video" : "Voice" }],
      },
    });
  }
  if (error) {
    if (missingPayloadColumn(error, { intro_shown: shown })) {
      return {
        ok: false,
        error: "Your site database needs the latest update before introductions can be shown. Please ask the site owner to apply migration 035.",
      };
    }
    return { ok: false, error: saveErrorMessage(error) };
  }
  await writeCompleteness(supabase, profileId, Boolean(me.email_otp_verified_at), {
    contentChanged: !isStaffRole(me.role),
    actorUserId: me.id,
    actorRole: me.role,
  });
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/desk/profiles");
  return { ok: true };
}

/** Soft draft so create Photos can upload before Personal is filled. */
export async function ensureCreateDraft(): Promise<
  { ok: true; id: string } | { ok: false; error: string }
> {
  const { supabase, me, user, accessToken, usingService } = await requireMember();
  if (isStaffRole(me.role)) {
    return { ok: false, error: "A staff or admin login cannot create a profile." };
  }
  const listed = await listOwnProfiles(supabase, me.id);
  const loginName = defaultProfileName({
    email: me.email ?? user.email,
    displayName: me.display_name,
    googleName: googleAccountName(user.user_metadata),
  });
  const openDraft = pickReusableCreateDraft(listed, loginName);
  if (openDraft?.id) {
    if (isStarterProfileName(openDraft.subject_full_name)) {
      const starterSurname = surnameFromFullName(loginName);
      await supabase
        .from("profiles")
        .update({
          subject_full_name: loginName,
          ...(starterSurname ? { surname: starterSurname } : {}),
        })
        .eq("id", openDraft.id)
        .eq("created_by", me.id);
    }
    if (me.active_profile_id !== openDraft.id) {
      await supabase.from("app_users").update({ active_profile_id: openDraft.id }).eq("id", me.id);
    }
    return { ok: true, id: openDraft.id };
  }
  if (!canAddProfile(listed.length)) {
    return { ok: false, error: "Profile limit reached for this login." };
  }
  const starterSurname = surnameFromFullName(loginName);

  const { allocateMemberCode } = await import("@/lib/profile/member-code");
  const payload: Record<string, unknown> = {
    created_by: me.id,
    status: "draft",
    creator_relationship: toDbCreatorRelationship("self"),
    profile_type: "vadhu",
    subject_full_name: loginName,
    surname: starterSurname || null,
    native_country: "India",
    current_country: "India",
    member_code: allocateMemberCode(memberCodeMeta({ profile_type: "vadhu", native_country: "India" })),
  };
  const inserted = await insertOwnProfile(
    supabase,
    payload,
    me.id,
    usingService ? undefined : accessToken,
  );
  if (!inserted.id) {
    const detail = [inserted.error?.message, inserted.error?.details, inserted.error?.hint]
      .filter(Boolean)
      .join(" · ");
    return {
      ok: false,
      error: detail || saveErrorMessage(inserted.error) || "Could not start the profile draft.",
    };
  }
  if (me.active_profile_id !== inserted.id) {
    await supabase.from("app_users").update({ active_profile_id: inserted.id }).eq("id", me.id);
  }
  return { ok: true, id: inserted.id };
}

export async function setIntroShown(profileId: string, shown: "about" | "video" | "audio") {
  const { supabase, me } = await requireMember();
  const data = await loadEditableProfile(supabase, me, profileId);
  if (!data) return;
  const { error } = await supabase
    .from("profiles")
    .update({ intro_shown: shown })
    .eq("id", profileId);
  if (error && missingPayloadColumn(error, { intro_shown: shown })) return;
  revalidatePath("/app");
  revalidatePath(`/app/profiles/${profileId}`);
}

export async function logMemberMediaChange(profileId: string, kind: "photo" | "video" | "audio", what: "added" | "replaced" | "removed") {
  // Soft gate — never bounce the album editor to /login mid-upload.
  const gate = await loadMemberGate();
  if (!gate.ok) return;
  const mine = await loadEditableProfile(gate.supabase, gate.me, profileId);
  if (!mine) return;
  const field = kind === "photo" ? "Photo" : kind === "video" ? "Video" : "Voice";
  const by = isStaffRole(gate.me.role) ? "staff" : "member";
  await writeAudit({
    actorUserId: gate.me.id,
    actorRole: gate.me.role,
    action: "profile.change",
    entityType: "profile",
    entityId: profileId,
    metadata: {
      by,
      changes: [{ field, from: "—", to: what === "replaced" ? "Replaced" : what === "removed" ? "Removed" : "Added" }],
    },
  });
  if (by === "staff") refreshDesk(["/desk/people", "/desk/profiles", "/desk/audit", `/app/profiles/${profileId}`]);
}

/**
 * Reliable Remove for album photos / intro clips.
 * Runs on the server (service client when available) so browser storage RLS
 * and silent zero-row deletes cannot leave the old file on screen.
 */
export async function removeUnpickedIntros(
  profileId: string,
  kinds: ("video" | "audio" | "about")[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  for (const kind of kinds) {
    const gate = await loadMemberGate();
    if (!gate.ok) return { ok: false, error: "Sign in again to save." };
    if (kind === "about") {
      const mine = await loadEditableProfile(gate.supabase, gate.me, profileId);
      if (!mine) return { ok: false, error: "This profile could not be saved just now." };
      const { error } = await gate.supabase.from("profiles").update({ about: null }).eq("id", profileId);
      if (error) return { ok: false, error: saveErrorMessage(error) };
      continue;
    }
    const { data: rows } = await gate.supabase
      .from("media")
      .select("id")
      .eq("profile_id", profileId)
      .eq("kind", kind);
    for (const row of rows ?? []) {
      const result = await removeOwnMedia(profileId, String(row.id), { silent: true });
      if (!result.ok && !/already removed/.test(result.error)) return result;
    }
  }
  revalidatePath(`/browse/${profileId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function removeOwnMedia(
  profileId: string,
  mediaId: string,
  options?: { silent?: boolean },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const gate = await loadMemberGate();
  if (!gate.ok) return { ok: false, error: "Sign in again to change this media." };
  if (!profileId || !mediaId || mediaId === "local") {
    return { ok: false, error: "That file could not be found." };
  }
  const mine = await loadEditableProfile(gate.supabase, gate.me, profileId);
  if (!mine) return { ok: false, error: "You cannot edit this profile right now." };

  const { data: row, error: readError } = await gate.supabase
    .from("media")
    .select("id, storage_path, kind, is_primary")
    .eq("id", mediaId)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (readError) return { ok: false, error: "This file could not be checked just now. Please try again." };
  if (!row) return { ok: false, error: "That file was already removed." };

  const { data: deleted, error: deleteError } = await gate.supabase
    .from("media")
    .delete()
    .eq("id", mediaId)
    .eq("profile_id", profileId)
    .select("id");
  if (deleteError || !deleted?.length) {
    return { ok: false, error: "This file could not be removed. Please try again." };
  }

  if (row.kind === "photo" && row.is_primary) {
    const { data: next } = await gate.supabase
      .from("media")
      .select("id")
      .eq("profile_id", profileId)
      .eq("kind", "photo")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (next?.id) {
      await gate.supabase.from("media").update({ is_primary: true }).eq("id", next.id).eq("profile_id", profileId);
    }
  }

  if (row.storage_path) {
    const storage = createServiceClient() ?? gate.supabase;
    await storage.storage.from("profile-media").remove([String(row.storage_path)]);
  }

  const field = row.kind === "photo" ? "Photo" : row.kind === "video" ? "Video" : "Voice";
  const by = isStaffRole(gate.me.role) ? "staff" : "member";
  if (!options?.silent) {
    await writeAudit({
      actorUserId: gate.me.id,
      actorRole: gate.me.role,
      action: "profile.change",
      entityType: "profile",
      entityId: profileId,
      metadata: { by, changes: [{ field, from: "—", to: "Removed" }] },
    });
    if (by === "staff") refreshDesk(["/desk/people", "/desk/profiles", "/desk/audit", `/app/profiles/${profileId}`]);
  }

  await writeCompleteness(gate.supabase, profileId, Boolean(gate.me.email_otp_verified_at), {
    contentChanged: !isStaffRole(gate.me.role),
    actorUserId: gate.me.id,
    actorRole: gate.me.role,
  });
  revalidatePath("/app");
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/desk/profiles");
  return { ok: true };
}

export async function refreshProfileCompleteness(profileId: string) {
  const gate = await loadMemberGate();
  if (!gate.ok) return;
  const data = await loadEditableProfile(gate.supabase, gate.me, profileId);
  if (!data) return;
  await writeCompleteness(gate.supabase, profileId, Boolean(gate.me.email_otp_verified_at), {
    contentChanged: !isStaffRole(gate.me.role),
    actorUserId: gate.me.id,
    actorRole: gate.me.role,
  });
  revalidatePath("/app");
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/app/chat");
  revalidatePath("/app/chat", "layout");
  revalidatePath("/desk/profiles");
}

/** Recompute must-haves and promote a finished draft into staff review. */
export async function syncOwnDraftReviewStatus(profileId: string): Promise<{
  status: string | null;
  is_complete: boolean;
} | null> {
  const gate = await loadMemberGate();
  if (!gate.ok) return null;
  const data = await loadEditableProfile(gate.supabase, gate.me, profileId);
  if (!data) return null;
  const previous = typeof data.status === "string" ? data.status : null;
  if (previous && previous !== "draft") {
    return { status: previous, is_complete: Boolean(data.is_complete) };
  }
  await writeCompleteness(gate.supabase, profileId, Boolean(gate.me.email_otp_verified_at), {
    contentChanged: !isStaffRole(gate.me.role),
    actorUserId: gate.me.id,
    actorRole: gate.me.role,
  });
  const { data: again } = await gate.supabase
    .from("profiles")
    .select("status, is_complete")
    .eq("id", profileId)
    .maybeSingle();
  revalidatePath("/app");
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/app/chat");
  revalidatePath("/app/chat", "layout");
  revalidatePath("/browse");
  revalidatePath("/");
  revalidatePath("/desk/profiles");
  return again
    ? { status: typeof again.status === "string" ? again.status : null, is_complete: Boolean(again.is_complete) }
    : null;
}
