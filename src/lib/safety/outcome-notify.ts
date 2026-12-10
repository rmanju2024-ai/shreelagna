import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAndDeliverNotice } from "@/lib/notify/house-notice";
import { orderedProfilePair } from "@/lib/desk/safety-actions";
import {
  safetyChatFrozenCopy,
  safetyChatOpenedCopy,
  safetyMatchHeldCopy,
  safetyMatchReleasedCopy,
  safetyProfileHiddenCopy,
  safetyProfileListedCopy,
  type SafetyOutcomeNotice,
} from "@/lib/safety/outcome-copy";

type Db = Pick<SupabaseClient, "from">;

async function ownersOf(db: Db, profileIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(profileIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const { data } = await db.from("profiles").select("id, created_by").in("id", ids);
  const map = new Map<string, string>();
  for (const row of data ?? []) {
    if (row.id && row.created_by) map.set(String(row.id), String(row.created_by));
  }
  return map;
}

async function threadHref(db: Db, left: string, right: string): Promise<string> {
  const [a, b] = orderedProfilePair(left, right);
  const { data } = await db.from("threads").select("id").eq("profile_a", a).eq("profile_b", b).maybeSingle();
  return data?.id ? `/app/chat/${data.id}` : "/app/chat";
}

async function deliverToProfiles(
  db: Db,
  profileIds: string[],
  noticeFor: (profileId: string) => SafetyOutcomeNotice,
) {
  const owners = await ownersOf(db, profileIds);
  await Promise.all(
    profileIds.map(async (profileId) => {
      const userId = owners.get(profileId);
      if (!userId) return;
      const notice = noticeFor(profileId);
      await recordAndDeliverNotice(db, {
        userId,
        kind: notice.kind,
        title: notice.title,
        body: notice.body,
        href: notice.href,
        forProfileId: profileId,
        matchProfileId: profileId,
      });
    }),
  );
}

/** After Desk saves enforce toggles — short outcome notices, never desk notes. */
export async function notifySafetyEnforceOutcomes(
  db: Db,
  args: {
    reporterProfileId: string | null | undefined;
    reportedProfileId: string | null | undefined;
    changes: { hide?: boolean; block?: boolean; freeze?: boolean };
    failed: readonly string[];
  },
): Promise<void> {
  const reporter = args.reporterProfileId ? String(args.reporterProfileId) : "";
  const reported = args.reportedProfileId ? String(args.reportedProfileId) : "";
  const failed = new Set(args.failed);
  const pair = [reporter, reported].filter(Boolean);

  if (typeof args.changes.freeze === "boolean" && !failed.has("freeze") && pair.length === 2) {
    const href = await threadHref(db, reporter, reported);
    const copy = args.changes.freeze ? safetyChatFrozenCopy(href) : safetyChatOpenedCopy(href);
    await deliverToProfiles(db, pair, () => copy);
  }

  if (typeof args.changes.hide === "boolean" && !failed.has("hide") && reported) {
    const copy = args.changes.hide ? safetyProfileHiddenCopy(reported) : safetyProfileListedCopy(reported);
    await deliverToProfiles(db, [reported], () => copy);
  }

  if (typeof args.changes.block === "boolean" && !failed.has("block") && pair.length === 2) {
    const copy = args.changes.block ? safetyMatchHeldCopy() : safetyMatchReleasedCopy();
    await deliverToProfiles(db, pair, () => copy);
  }
}
