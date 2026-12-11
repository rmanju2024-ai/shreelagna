import type { SupabaseClient } from "@supabase/supabase-js";
import { profileViewedCopy } from "@/lib/match/alert-copy";
import { shouldDeliverProfileViewAlert } from "@/lib/match/profile-settings";
import { displayFirstName } from "@/lib/profile/options";
import { deliverHouseNotice } from "@/lib/notify/deliver";

type NoticeClient = { from: (table: string) => unknown };
type QueryClient = Pick<SupabaseClient, "from">;

export async function recordCollapsibleNotice(
  supabase: NoticeClient,
  input: {
    userId: string;
    kind: string;
    title: string;
    body: string;
    href: string;
    matchProfileId?: string | null;
    forProfileId?: string | null;
    mobileHint?: string | null;
  },
): Promise<{ created: boolean }> {
  const client = supabase as QueryClient;
  const matchId = input.matchProfileId ?? null;
  const forId = input.forProfileId ?? null;
  let existing: { id: string } | null = null;
  if (matchId) {
    let found = client
      .from("notices")
      .select("id")
      .eq("user_id", input.userId)
      .eq("kind", input.kind)
      .eq("match_profile_id", matchId);
    if (forId) found = found.eq("for_profile_id", forId);
    const row = await found.order("created_at", { ascending: false }).limit(1).maybeSingle();
    existing = row.data ?? null;
    if (!existing?.id && forId) {
      const older = await client
        .from("notices")
        .select("id")
        .eq("user_id", input.userId)
        .eq("kind", input.kind)
        .eq("match_profile_id", matchId)
        .is("for_profile_id", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      existing = older.data ?? null;
    }
  }
  if (existing?.id) {
    // Profile views and shortlists should resurface as unread when they happen again.
    if (input.kind === "profile_view" || input.kind === "shortlist") {
      await client
        .from("notices")
        .update({
          title: input.title,
          body: input.body,
          href: input.href,
          match_profile_id: matchId,
          for_profile_id: forId,
          read_at: null,
          created_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      return { created: true };
    }
    await client
      .from("notices")
      .update({
        title: input.title,
        body: input.body,
        href: input.href,
      })
      .eq("id", existing.id)
      .is("read_at", null);
    return { created: false };
  }
  const inserted = await client.from("notices").insert({
    user_id: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    href: input.href,
    match_profile_id: matchId,
    for_profile_id: forId,
  });
  if (inserted && typeof inserted === "object" && "error" in inserted && inserted.error) {
    if (input.kind === "profile_view" && matchId) {
      let existingView = client
        .from("notices")
        .select("id")
        .eq("user_id", input.userId)
        .eq("kind", input.kind)
        .eq("match_profile_id", matchId);
      existingView = forId ? existingView.eq("for_profile_id", forId) : existingView.is("for_profile_id", null);
      const prior = await existingView
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (prior.data?.id) {
        await client
          .from("notices")
          .update({
            title: input.title,
            body: input.body,
            href: input.href,
            for_profile_id: forId,
            read_at: null,
            created_at: new Date().toISOString(),
          })
          .eq("id", prior.data.id);
        return { created: true };
      }
    }
    return { created: false };
  }
  return { created: true };
}

export async function recordAndDeliverNotice(
  supabase: NoticeClient,
  input: {
    userId: string;
    kind: string;
    title: string;
    body: string;
    href: string;
    matchProfileId?: string | null;
    forProfileId?: string | null;
    mobileHint?: string | null;
  },
): Promise<void> {
  const { created } = await recordCollapsibleNotice(supabase, input);
  if (!created) return;
  await deliverHouseNotice({
    userId: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    href: input.href,
    mobileHint: input.mobileHint,
  });
}

/** Keep every staff comment. A new sentence is a new alert. The same sentence is not stored twice. */
export async function recordStaffReviewNotice(
  supabase: NoticeClient,
  input: { userId: string; profileId: string; body: string },
): Promise<void> {
  const client = supabase as QueryClient;
  const body = input.body.trim();
  if (!body) return;
  const latest = await client
    .from("notices")
    .select("body")
    .eq("user_id", input.userId)
    .eq("kind", "staff_review")
    .eq("for_profile_id", input.profileId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (String(latest.data?.body ?? "").trim() === body) return;
  await client.from("notices").insert({
    user_id: input.userId,
    kind: "staff_review",
    title: "Expert's note",
    body,
    href: `/app/profiles/${input.profileId}`,
    match_profile_id: input.profileId,
    for_profile_id: input.profileId,
  });
}

/** Fill a missing view alert. Do not move an older visitor to the top. */
export async function syncProfileViewNotices(supabase: NoticeClient, userId: string, profileId: string): Promise<boolean> {
  const client = supabase as QueryClient;
  const { data: ownProfile } = await client
    .from("profiles")
    .select("notify_profile_views, status, created_by")
    .eq("id", profileId)
    .maybeSingle();
  const ownerId = typeof ownProfile?.created_by === "string" ? ownProfile.created_by : userId;
  const { data: owner } = await client.from("app_users").select("role").eq("id", ownerId).maybeSingle();
  if (
    !shouldDeliverProfileViewAlert({
      notifyPref: ownProfile?.notify_profile_views,
      profileStatus: typeof ownProfile?.status === "string" ? ownProfile.status : null,
      ownerRole: typeof owner?.role === "string" ? owner.role : null,
    })
  ) {
    return false;
  }
  const { data: views } = await client
    .from("profile_views")
    .select("viewer_profile_id, viewed_at")
    .eq("viewed_profile_id", profileId)
    .order("viewed_at", { ascending: false })
    .limit(12);
  const viewerIds = [
    ...new Set(
      ((views ?? []) as { viewer_profile_id?: string }[])
        .map((row) => String(row.viewer_profile_id ?? ""))
        .filter((id) => id.length > 0 && id !== profileId),
    ),
  ];
  if (!viewerIds.length) return false;
  const [{ data: viewers }, { data: already }] = await Promise.all([
    client.from("profiles").select("id, subject_full_name").in("id", viewerIds),
    client
      .from("notices")
      .select("match_profile_id")
      .eq("user_id", userId)
      .eq("kind", "profile_view")
      .eq("for_profile_id", profileId)
      .in("match_profile_id", viewerIds),
  ]);
  const known = new Set(((already ?? []) as { match_profile_id?: string | null }[]).map((row) => String(row.match_profile_id ?? "")));
  const viewerName = new Map<string, string>(
    ((viewers ?? []) as { id: string; subject_full_name?: string | null }[]).map((row) => [
      String(row.id),
      displayFirstName(String(row.subject_full_name ?? "")) || "Someone",
    ]),
  );
  const missing = viewerIds.filter((viewerId) => !known.has(viewerId));
  const results = await Promise.all(
    missing.map((viewerId) => {
      const copy = profileViewedCopy(viewerName.get(viewerId) || "Someone");
      return recordCollapsibleNotice(supabase, {
        userId,
        kind: copy.kind,
        title: copy.title,
        body: copy.body,
        href: `/browse/${viewerId}`,
        matchProfileId: viewerId,
        forProfileId: profileId,
      });
    }),
  );
  return results.some(({ created }) => created);
}

export function noticeProfileListed(status: string | null | undefined): boolean {
  if (!status || status === "banned") return false;
  return status !== "deleted";
}
