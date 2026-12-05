"use server";

import { ensureAppUser } from "@/lib/auth/session";
import { vapidConfigured, vapidPublicKey } from "@/lib/notify/web-push";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { readSessionFromCookies } from "@/lib/supabase/user-rest";

export async function getPushClientConfig(): Promise<{ publicKey: string }> {
  return { publicKey: vapidConfigured() ? vapidPublicKey() : "" };
}

export type PushActionResult = { ok: true } | { ok: false; error: string };

type PushKeys = { endpoint: string; p256dh: string; auth: string; userAgent?: string };

async function memberDb() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Sign in again." };
  const cookieSession = await readSessionFromCookies();
  if (cookieSession) await supabase.auth.setSession(cookieSession);
  const me = await ensureAppUser(supabase, user);
  if (!me) return { error: "Sign in again." };
  return { db: supabase, me };
}

export async function getPushSubscriptionStatus(endpoint: string): Promise<
  { ok: true; registered: boolean } | { ok: false; error: string }
> {
  const auth = await memberDb();
  if ("error" in auth) return { ok: false, error: String(auth.error ?? "Sign in again.") };
  const { data, error } = await auth.db.from("push_subscriptions").select("id")
    .eq("user_id", auth.me.id).eq("endpoint", endpoint).maybeSingle();
  if (error) return { ok: false, error: "Could not check device alerts. Try again." };
  return { ok: true, registered: Boolean(data) };
}

export async function savePushSubscription(input: PushKeys): Promise<PushActionResult> {
  const auth = await memberDb();
  if ("error" in auth) return { ok: false, error: String(auth.error ?? "Sign in again.") };
  const endpoint = String(input.endpoint ?? "").trim();
  const p256dh = String(input.p256dh ?? "").trim();
  const authKey = String(input.auth ?? "").trim();
  if (!endpoint.startsWith("https://") || !p256dh || !authKey) {
    return { ok: false, error: "That notification subscription is incomplete." };
  }
  const db = createServiceClient() ?? auth.db;
  const { error } = await db.from("push_subscriptions").upsert(
    {
      user_id: auth.me.id,
      profile_id: auth.me.active_profile_id,
      endpoint,
      p256dh,
      auth: authKey,
      user_agent: String(input.userAgent ?? "").slice(0, 400) || null,
    },
    { onConflict: "endpoint" },
  );
  if (error) return { ok: false, error: "Could not save this device. Try again in a moment." };
  // One place per member: the installed app and the browser must not both ring.
  await db.from("push_subscriptions").delete().eq("user_id", auth.me.id).neq("endpoint", endpoint);
  return { ok: true };
}

export async function dropPushSubscription(endpointRaw: string): Promise<PushActionResult> {
  const auth = await memberDb();
  if ("error" in auth) return { ok: false, error: String(auth.error ?? "Sign in again.") };
  const endpoint = String(endpointRaw ?? "").trim();
  if (!endpoint) return { ok: true };
  const db = createServiceClient() ?? auth.db;
  const { error } = await db.from("push_subscriptions").delete().eq("user_id", auth.me.id).eq("endpoint", endpoint);
  return error ? { ok: false, error: "Could not turn off device alerts. Try again." } : { ok: true };
}
