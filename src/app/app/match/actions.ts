"use server";

import { ensureAppUser } from "@/lib/auth/session";
import { writeAudit } from "@/lib/desk/audit";
import { recordAndDeliverNotice } from "@/lib/notify/house-notice";
import { missingPayloadColumn, isMissingColumnError } from "@/lib/profile/db-errors";
import { chatReceivedCopy, interestAcceptedCopy, interestAcceptedOwnCopy, interestDeclinedCopy } from "@/lib/match/alert-copy";
import { canAlertInterest, parseContactReleaseMode } from "@/lib/match/profile-settings";
import { orderedProfilePair, pairCanChat, hasAcceptedInterest, isStalePending, trimDeclineReason } from "@/lib/match/interest-status";
import { loadMembership } from "@/lib/membership/load";
import { canSearchFamilies } from "@/lib/profile/visibility";
import { loadBlockedProfileIds } from "@/lib/safety/blocked";
import { loadHouseReady, viewerEmailVerified } from "@/lib/profile/house-ready";
import { displayFirstName } from "@/lib/profile/options";
import { previewText } from "@/lib/match/chat-ui";
import { safeNextPath } from "@/lib/auth/safe-next";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { readSessionFromCookies } from "@/lib/supabase/user-rest";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";

async function requireMember() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app");
  const cookieSession = await readSessionFromCookies();
  if (cookieSession) await supabase.auth.setSession(cookieSession);
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");
  const admin = createServiceClient();
  return { supabase: admin ?? supabase, me };
}

function orderedPair(a: string, b: string): [string, string] {
  return orderedProfilePair(a, b);
}

export async function expireStaleInterests(profileId?: string) {
  const { supabase } = await requireMember();
  const rpc = await supabase.rpc("expire_stale_interests");
  if (!rpc.error) return;
  if (!profileId) return;
  const { data } = await supabase
    .from("interests")
    .select("id, created_at, status")
    .eq("status", "pending")
    .or(`from_profile_id.eq.${profileId},to_profile_id.eq.${profileId}`);
  const stale = (data ?? []).filter((row) => isStalePending(row.created_at));
  if (!stale.length) return;
  await supabase
    .from("interests")
    .update({ status: "expired", responded_at: new Date().toISOString() })
    .in(
      "id",
      stale.map((row) => row.id),
    );
}

export async function respondInterest(formData: FormData) {
  const { supabase, me } = await requireMember();
  const id = String(formData.get("interest_id") ?? "");
  const next = String(formData.get("decision") ?? "");
  if (!id || (next !== "accepted" && next !== "declined")) redirect("/app/interests");

  const { data: row } = await supabase
    .from("interests")
    .select("id, from_profile_id, to_profile_id, status, created_at")
    .eq("id", id)
    .maybeSingle();
  if (!row) redirect("/app/interests");

  const { data: mine } = await supabase
    .from("profiles")
    .select("id, status, subject_full_name")
    .eq("created_by", me.id)
    .eq("id", row.to_profile_id)
    .maybeSingle();
  if (!mine) redirect("/app/interests");
  if (mine.status !== "active") redirect("/app/interests?hold=1");
  if (next === "accepted") {
    const house = await loadHouseReady(supabase, mine.id, viewerEmailVerified(me));
    if (!house?.ready) redirect("/app/interests?error=incomplete");
  }
  let { data: other } = await supabase
    .from("profiles")
    .select("id, status, created_by, subject_full_name, notify_interest")
    .eq("id", row.from_profile_id)
    .maybeSingle();
  if (!other) {
    const retry = await supabase
      .from("profiles")
      .select("id, status, created_by, subject_full_name")
      .eq("id", row.from_profile_id)
      .maybeSingle();
    other = retry.data as typeof other;
  }
  if (!other || other.status !== "active") redirect("/app/interests");

  if (isStalePending(row.created_at)) {
    await supabase
      .from("interests")
      .update({ status: "expired", responded_at: new Date().toISOString() })
      .eq("id", id);
    revalidatePath("/app/interests");
    redirect("/app/interests");
  }

  const reason = next === "declined" ? trimDeclineReason(formData.get("reason")) : null;
  const payload: Record<string, unknown> = { status: next, responded_at: new Date().toISOString() };
  if (next === "declined") payload.decline_reason = reason;
  let changed = await supabase
    .from("interests")
    .update(payload)
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  const { error } = changed;
  if (error && missingPayloadColumn(error, payload)) {
    const retry = { status: next, responded_at: payload.responded_at };
    changed = await supabase
      .from("interests")
      .update(retry)
      .eq("id", id)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
  }
  if (changed.error) {
    revalidatePath("/app/interests");
    redirect("/app/interests?error=sql");
  }
  // A second click or concurrent response finds no pending row and must not repeat side effects.
  if (!changed.data) redirect("/app/interests");

  if (next === "accepted") {
    const [a, b] = orderedPair(row.from_profile_id, row.to_profile_id);
    await supabase.from("threads").insert({ profile_a: a, profile_b: b });
    const { data: thread } = await supabase
      .from("threads")
      .select("id")
      .eq("profile_a", a)
      .eq("profile_b", b)
      .maybeSingle();
    const copy = interestAcceptedCopy(
      displayFirstName(other.subject_full_name ?? "there"),
      displayFirstName(mine.subject_full_name ?? "A member"),
    );
    const notices = createServiceClient() ?? supabase;
    if (canAlertInterest(other)) {
      await recordAndDeliverNotice(notices, {
        userId: other.created_by,
        kind: copy.kind,
        title: copy.title,
        body: copy.body,
        href: thread?.id ? `/app/chat/${thread.id}` : "/app/chat",
        matchProfileId: mine.id,
        forProfileId: other.id,
      });
    }
    const own = interestAcceptedOwnCopy(displayFirstName(other.subject_full_name ?? "A member"));
    await recordAndDeliverNotice(notices, {
      userId: me.id,
      kind: own.kind,
      title: own.title,
      body: own.body,
      href: "/app/interests",
      matchProfileId: other.id,
      forProfileId: mine.id,
    });
  }

  if (next === "declined") {
    const copy = interestDeclinedCopy(
      displayFirstName(other.subject_full_name ?? "there"),
      displayFirstName(mine.subject_full_name ?? "A member"),
      reason,
    );
    const noticeDb = createServiceClient() ?? supabase;
    if (canAlertInterest(other)) {
      await recordAndDeliverNotice(noticeDb, {
        userId: other.created_by,
        kind: copy.kind,
        title: copy.title,
        body: copy.body,
        href: "/app/interests",
        matchProfileId: mine.id,
        forProfileId: other.id,
      });
    }
  }

  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: next === "accepted" ? "interest.accepted" : "interest.declined",
    entityType: "interest",
    entityId: id,
    metadata: { from: row.from_profile_id, to: row.to_profile_id },
  });
  revalidatePath("/app/interests");
  revalidatePath("/app/chat");
  revalidatePath("/app/alerts");
  revalidatePath("/", "layout");
  redirect(next === "accepted" ? "/app/chat" : "/app/interests");
}

export async function savePrivacy(formData: FormData) {
  await saveProfileSettings(formData);
}

export async function saveProfileSettings(formData: FormData) {
  const { supabase, me } = await requireMember();
  const profileId = String(formData.get("profile_id") ?? "");
  if (!profileId) redirect("/app");
  const { data: mine } = await supabase
    .from("profiles")
    .select("id, status")
    .eq("id", profileId)
    .eq("created_by", me.id)
    .maybeSingle();
  if (!mine) redirect("/app");
  const paused = formData.get("pause_profile") === "on";
  const payload: Record<string, unknown> = {
    hide_last_seen: formData.get("hide_last_seen") === "on",
    hide_photo_until_accept: formData.get("hide_photo_until_accept") === "on",
    hide_details_until_accept: formData.get("hide_details_until_accept") === "on",
    contact_release_mode: parseContactReleaseMode(formData.get("contact_release_mode")),
    notify_profile_views: formData.get("notify_profile_views") === "on",
    notify_interest: formData.get("notify_interest") === "on",
  };
  if (mine.status === "active" || mine.status === "hidden") {
    payload.status = paused ? "hidden" : "active";
  }
  let { error } = await supabase.from("profiles").update(payload).eq("id", profileId);
  while (error && missingPayloadColumn(error, payload)) {
    delete payload[missingPayloadColumn(error, payload)!];
    const again = await supabase.from("profiles").update(payload).eq("id", profileId);
    error = again.error;
  }
  if (error) redirect("/app/settings?error=save");
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "profile.privacy",
    entityType: "profile",
    entityId: profileId,
    metadata: {
      paused,
      status: payload.status,
      hideLastSeen: payload.hide_last_seen,
      hidePhotos: payload.hide_photo_until_accept,
      hideDetails: payload.hide_details_until_accept,
      contactRelease: payload.contact_release_mode,
    },
  });
  revalidatePath(`/app/profiles/${profileId}`);
  revalidatePath("/app/settings");
  revalidatePath("/browse");
  revalidatePath("/", "layout");
  redirect("/app/settings");
}

export async function sendChat(formData: FormData) {
  const posted = await postChatMessage(formData);
  redirect(posted.bounce);
}

export async function sendPeekChat(formData: FormData) {
  return postChatMessage(formData);
}

export async function markPeekRead(formData: FormData) {
  const { supabase, me } = await requireMember();
  const threadId = String(formData.get("thread_id") ?? "");
  const toId = String(formData.get("to_profile_id") ?? "");
  if (!threadId || !me.active_profile_id) return { ok: false };
  const { data: thread } = await supabase
    .from("threads")
    .select("profile_a, profile_b")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread || (thread.profile_a !== me.active_profile_id && thread.profile_b !== me.active_profile_id)) {
    return { ok: false };
  }
  const now = new Date().toISOString();
  const update = await supabase
    .from("messages")
    .update({ read_at: now })
    .eq("thread_id", threadId)
    .neq("sender_profile_id", me.active_profile_id)
    .is("read_at", null);
  if (update.error && !isMissingColumnError(update.error, "read_at")) {
    return { ok: false };
  }
  await supabase
    .from("notices")
    .update({ read_at: now })
    .eq("user_id", me.id)
    .eq("kind", "chat")
    .eq("href", `/app/chat/${threadId}`)
    .is("read_at", null);
  if (toId) revalidatePath(`/browse/${toId}`);
  revalidatePath("/app/alerts");
  return { ok: true };
}

async function postChatMessage(formData: FormData) {
  const { supabase, me } = await requireMember();
  const next = String(formData.get("next") ?? "").trim();
  const toId = String(formData.get("to_profile_id") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  let threadId = String(formData.get("thread_id") ?? "");
  const bounce = safeNextPath(next, toId ? `/browse/${toId}` : "/app/chat");
  if (body.length < 1) return { ok: false as const, bounce, threadId: threadId || null };
  if (!threadId && toId && me.active_profile_id) {
    const [a, b] = orderedPair(me.active_profile_id, toId);
    await supabase.from("threads").insert({ profile_a: a, profile_b: b });
    const { data: made } = await supabase
      .from("threads")
      .select("id")
      .eq("profile_a", a)
      .eq("profile_b", b)
      .maybeSingle();
    threadId = made?.id ?? "";
  }
  if (!threadId) return { ok: false as const, bounce, threadId: null };
  const { data: thread } = await supabase
    .from("threads")
    .select("id, profile_a, profile_b, frozen")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread || thread.frozen) return { ok: false as const, bounce, threadId };
  const { data: pair } = await supabase
    .from("profiles")
    .select("id, status, created_by, subject_full_name")
    .in("id", [thread.profile_a, thread.profile_b]);
  const mine = (pair ?? []).find((p) => p.created_by === me.id);
  const other = (pair ?? []).find((p) => p.created_by !== me.id);
  if (!mine || !canSearchFamilies(mine.status) || !other || other.status !== "active") {
    return { ok: false as const, bounce, threadId };
  }
  const [blocked, interestResult, myAccess] = await Promise.all([
    loadBlockedProfileIds(createServiceClient() ?? supabase, [mine.id, other.id]),
    supabase
      .from("interests")
      .select("from_profile_id, to_profile_id, status, created_at")
      .or(
        `and(from_profile_id.eq.${mine.id},to_profile_id.eq.${other.id}),and(from_profile_id.eq.${other.id},to_profile_id.eq.${mine.id})`,
      )
      .limit(8),
    loadMembership(supabase, me, { id: mine.id }),
  ]);
  const interestRows = interestResult.data ?? [];
  if (blocked.has(mine.id) || blocked.has(other.id)) {
    return { ok: false as const, bounce, threadId };
  }
  if (!pairCanChat(interestRows, mine.id, other.id)) return { ok: false as const, bounce, threadId };
  const acceptedPair = hasAcceptedInterest(interestRows, mine.id, other.id);
  if (!myAccess.live && !acceptedPair) return { ok: false as const, bounce, threadId };
  const text = body.slice(0, 4000);
  const inserted = await supabase.from("messages").insert({
    thread_id: threadId,
    sender_profile_id: mine.id,
    body: text,
  });
  if (inserted.error) return { ok: false as const, bounce, threadId };
  const senderName = displayFirstName(mine.subject_full_name ?? "Match");
  const viewerFirst = displayFirstName(other.subject_full_name ?? "there");
  const copy = chatReceivedCopy(viewerFirst, senderName, previewText(text, 80));
  const notify = createServiceClient() ?? supabase;
  const recipientId = other.created_by;
  const notice = {
    user_id: recipientId,
    kind: copy.kind,
    title: copy.title,
    body: copy.body,
    href: `/app/chat/${threadId}`,
    match_profile_id: mine.id,
    for_profile_id: other.id,
  };
  after(async () => {
    await notify.from("notices").insert(notice);
    revalidatePath(`/app/chat/${threadId}`);
    revalidatePath("/app/chat");
    revalidatePath("/app/alerts");
    revalidatePath(`/browse/${other.id}`);
  });
  return { ok: true as const, bounce, threadId };
}

async function ownChatMessage(threadId: string, messageId: string) {
  const { supabase, me } = await requireMember();
  if (!threadId || !messageId || !me.active_profile_id) return { ok: false as const, supabase, me, row: null };
  const { data: thread } = await supabase
    .from("threads")
    .select("id, profile_a, profile_b, frozen")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread || thread.frozen) return { ok: false as const, supabase, me, row: null };
  if (thread.profile_a !== me.active_profile_id && thread.profile_b !== me.active_profile_id) {
    return { ok: false as const, supabase, me, row: null };
  }
  const full = await supabase
    .from("messages")
    .select("id, thread_id, sender_profile_id, body, deleted_at")
    .eq("id", messageId)
    .eq("thread_id", threadId)
    .maybeSingle();
  type ChatMsgRow = {
    id: string | number;
    thread_id: string;
    sender_profile_id: string;
    body: string;
    deleted_at?: string | null;
  };
  const slim = full.error
    ? await supabase
        .from("messages")
        .select("id, thread_id, sender_profile_id, body")
        .eq("id", messageId)
        .eq("thread_id", threadId)
        .maybeSingle()
    : full;
  const row = (slim.data ?? null) as ChatMsgRow | null;
  if (!row || row.sender_profile_id !== me.active_profile_id) return { ok: false as const, supabase, me, row: null };
  return { ok: true as const, supabase, me, row };
}

export async function editChatMessage(formData: FormData) {
  const threadId = String(formData.get("thread_id") ?? "");
  const messageId = String(formData.get("message_id") ?? "");
  const body = String(formData.get("body") ?? "").trim().slice(0, 4000);
  if (body.length < 1) return { ok: false as const };
  const owned = await ownChatMessage(threadId, messageId);
  if (!owned.ok || owned.row?.deleted_at) return { ok: false as const };
  const patch: Record<string, string> = { body, edited_at: new Date().toISOString() };
  let updated = await owned.supabase.from("messages").update(patch).eq("id", messageId);
  if (updated.error && isMissingColumnError(updated.error, "edited_at")) {
    delete patch.edited_at;
    updated = await owned.supabase.from("messages").update(patch).eq("id", messageId);
  }
  if (updated.error) return { ok: false as const };
  revalidatePath(`/app/chat/${threadId}`);
  revalidatePath("/app/chat");
  return { ok: true as const };
}

export async function deleteChatThread(formData: FormData) {
  const { supabase, me } = await requireMember();
  const threadId = String(formData.get("thread_id") ?? "");
  if (!threadId || !me.active_profile_id) redirect("/app/chat");
  const db = createServiceClient() ?? supabase;
  const { data: thread } = await db
    .from("threads")
    .select("id, profile_a, profile_b")
    .eq("id", threadId)
    .maybeSingle();
  if (!thread || (thread.profile_a !== me.active_profile_id && thread.profile_b !== me.active_profile_id)) {
    redirect("/app/chat");
  }
  await db.from("messages").delete().eq("thread_id", threadId);
  await db.from("threads").delete().eq("id", threadId);
  await writeAudit({
    actorUserId: me.id,
    actorRole: me.role,
    action: "chat.thread.delete",
    entityType: "thread",
    entityId: threadId,
  });
  revalidatePath("/app/chat");
  redirect("/app/chat");
}

export async function deleteChatMessage(formData: FormData) {
  const threadId = String(formData.get("thread_id") ?? "");
  const messageId = String(formData.get("message_id") ?? "");
  const owned = await ownChatMessage(threadId, messageId);
  if (!owned.ok) return { ok: false as const };
  const now = new Date().toISOString();
  const soft = await owned.supabase.from("messages").update({ deleted_at: now }).eq("id", messageId);
  if (soft.error) {
    const gone = await owned.supabase.from("messages").delete().eq("id", messageId);
    if (gone.error) return { ok: false as const };
  }
  await writeAudit({
    actorUserId: owned.me.id,
    actorRole: owned.me.role,
    action: "chat.message.delete",
    entityType: "message",
    entityId: messageId,
    metadata: { thread: threadId },
  });
  revalidatePath(`/app/chat/${threadId}`);
  revalidatePath("/app/chat");
  return { ok: true as const };
}

export async function recordProfileView(viewerId: string, viewedId: string) {
  if (!viewerId || !viewedId || viewerId === viewedId) return;
  const { supabase, me } = await requireMember();
  const { data: owned } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", viewerId)
    .eq("created_by", me.id)
    .maybeSingle();
  if (!owned) return;
  const now = new Date().toISOString();
  const { error } = await supabase.from("profile_views").upsert(
    {
      viewer_profile_id: viewerId,
      viewed_profile_id: viewedId,
      viewed_at: now,
    },
    { onConflict: "viewer_profile_id,viewed_profile_id" },
  );
  if (error) {
    await supabase.from("profile_views").insert({
      viewer_profile_id: viewerId,
      viewed_profile_id: viewedId,
    });
  }
}
