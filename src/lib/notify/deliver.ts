import { SITE_NAME } from "@/lib/brand";
import { isStaffRole } from "@/lib/desk/access";
import { toArattaiMobile } from "@/lib/notify/arattai";
import { notifyConfigured, sendChannelAlert, type AlertKind } from "@/lib/notify/channel";
import { createServiceClient } from "@/lib/supabase/server";
import { sendWebPushesToUser } from "@/lib/notify/web-push";
import { shouldDeliverHouseChannels, type PushNoticeInput } from "@/lib/notify/push-payload";

export type HouseNotice = PushNoticeInput & {
  userId: string;
  kind?: string;
  mobileHint?: string | null;
};

async function loadAlertMobile(userId: string, mobileHint?: string | null): Promise<string | null> {
  const db = createServiceClient();
  if (!db) return toArattaiMobile(mobileHint);
  const account = await db.from("app_users").select("id, notify_whatsapp").eq("id", userId).maybeSingle();
  if (account.data && account.data.notify_whatsapp === false) return null;
  const profile = await db
    .from("profiles")
    .select("subject_mobile, phone_otp_verified_at")
    .eq("created_by", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!profile.data?.phone_otp_verified_at) return null;
  return (
    toArattaiMobile(mobileHint) ||
    toArattaiMobile(typeof profile.data.subject_mobile === "string" ? profile.data.subject_mobile : null)
  );
}

function alertKindForNotice(kind?: string): AlertKind {
  if (kind === "interest_accepted" || kind === "accepted") return "accepted";
  if (kind === "plan" || kind?.startsWith("plan")) return "plan";
  if (kind === "interest" || kind === "interest_received") return "interest";
  return "notice";
}

/** Web Push + WhatsApp for house notices. Never used for in-app family chat. */
export async function deliverHouseNotice(notice: HouseNotice): Promise<void> {
  if (!shouldDeliverHouseChannels(notice.kind)) return;
  // Admin/staff Google logins are desk tools — never ring them for member dating alerts.
  const db = createServiceClient();
  if (db) {
    const { data: account } = await db.from("app_users").select("role").eq("id", notice.userId).maybeSingle();
    if (isStaffRole(typeof account?.role === "string" ? account.role : null)) return;
  }
  const payload: PushNoticeInput = {
    title: notice.title,
    body: notice.body,
    href: notice.href,
    kind: notice.kind,
  };
  const pushed = await sendWebPushesToUser(notice.userId, payload).catch(() => 0);
  if (typeof pushed === "number" && pushed > 0) return;
  if (!notifyConfigured()) return;
  const mobile = await loadAlertMobile(notice.userId, notice.mobileHint);
  if (!mobile) return;
  const line = (notice.body || notice.title).slice(0, 120);
  await sendChannelAlert(alertKindForNotice(notice.kind), mobile, [
    notice.title.slice(0, 60) || SITE_NAME,
    line,
  ]).catch(() => undefined);
}
