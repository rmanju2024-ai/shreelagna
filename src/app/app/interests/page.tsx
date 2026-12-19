import Link from "next/link";
import { InboxSwitcher, InboxSwitcherNav } from "@/components/inbox-switcher";
import { LikesSeen } from "@/components/likes-seen";
import { LiveRefresh } from "@/components/live-refresh";
import { InboxBoard, type InboxNote } from "@/app/app/interests/inbox-board";
import { pickDefaultInterestSection, SECTIONS, type SectionId } from "@/lib/match/likes-sections";
import { expireStaleInterestsForMember } from "@/lib/match/expire-interests";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import {
  effectiveInterestStatus,
  formatInboxWhen,
  interestExpireHint,
  interestHistoryReason,
  interestStatusLabel,
  isHistoryStatus,
  type InterestStatus,
} from "@/lib/match/interest-status";
import { pageCount, pageItems, thumbMediaUrl } from "@/lib/match/inbox-card";
import { DISCOVER_PAGE_SIZE } from "@/lib/match/browse-query";
import { yearsFromDob } from "@/lib/profile/completeness";
import { formatHeightImperial } from "@/lib/profile/match-compare";
import { displayFirstName } from "@/lib/profile/options";
import { ListingLockPanel } from "@/components/marriage-fixed-lock";
import { isListedProfileStatus, listingLockKind, workingProfileStatus } from "@/lib/profile/visibility";
import { profileOpenHref } from "@/lib/ui/dismiss";
import { createServiceClient } from "@/lib/supabase/server";
import { requireWorkingProfile } from "@/lib/profile/working-profile";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { ProfileFinishBanner } from "@/components/profile-finish-banner";
import { redirectHouseFromMemberSurface } from "@/lib/profile/member-surface";
import { isMissingColumnError } from "@/lib/profile/db-errors";
import {
  archiveCounterpart,
  archiveInterestScope,
  collectInterestBatches,
  collectInterestRows,
  INTEREST_VIEW_HISTORY_MAX,
  interestPhotoAlbums,
  interestPhotoVisibility,
  loadInterestBlocks,
  newestInterestFirst,
} from "./interest-data";
import { interestFeedback } from "./interest-feedback";

function nestedName(value: unknown): string | null {
  if (Array.isArray(value) && value[0] && typeof value[0] === "object" && "name" in value[0]) {
    return String((value[0] as { name: unknown }).name);
  }
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name: unknown }).name);
  }
  return null;
}

type ProfileSnap = {
  id: string;
  subject_full_name: string | null;
  status?: string | null;
  date_of_birth?: string | null;
  current_city?: string | null;
  current_state?: string | null;
  native_state?: string | null;
  hide_photo_until_accept?: boolean | null;
  height_cm?: number | null;
  qualification?: string | null;
  occupation?: string | null;
  religions?: unknown;
  communities?: unknown;
};

type InterestRow = {
  id: string;
  created_at: string;
  from_profile_id: string;
  to_profile_id: string;
  status?: string | null;
  responded_at?: string | null;
  decline_reason?: string | null;
};

type InterestSearch = Record<string, string | string[] | undefined>;

/** Sync shell so dock hops show Interests chrome immediately (like Discover). */
export default function InterestsPage({ searchParams }: { searchParams: Promise<InterestSearch> }) {
  return (
    <PageShell bleed>
      <Suspense fallback={null}>
        <InterestsHouseGate />
      </Suspense>
      {/* Same bleed + inbox-unified stack as Chats so Switch→tabs spacing matches. */}
      <div className="inbox-unified">
        <Suspense fallback={<InboxSwitcherNav active="likes" />}>
          <InboxSwitcher active="likes" />
        </Suspense>
        <Suspense fallback={<InterestsOpeningFallback />}>
          <InterestsBody searchParams={searchParams} />
        </Suspense>
      </div>
    </PageShell>
  );
}

async function InterestsHouseGate() {
  await redirectHouseFromMemberSurface();
  return null;
}

function InterestsOpeningFallback() {
  return (
    <div className="sx-stage">
      <h1 className="sr-only">Interests</h1>
      <InterestsBoardSkeleton />
    </div>
  );
}

async function InterestsBody({ searchParams }: { searchParams: Promise<InterestSearch> }) {
  const query = await searchParams;
  const section = SECTIONS.find((item) => item.id === query.s)?.id;
  const raw = Number(Array.isArray(query.page) ? query.page[0] : query.page);
  const page = Number.isInteger(raw) && raw > 0 ? raw : 1;
  return <InterestsView only={section} page={page} feedback={interestFeedback(query)} />;
}

export async function InterestsView({ only, page = 1, feedback }: {
  only?: SectionId;
  page?: number;
  feedback?: ReturnType<typeof interestFeedback>;
} = {}) {
  return (
    <div className="sx-stage">
      <LiveRefresh tables={["interests"]} debounceMs={300} />
      <h1 className="sr-only">Interests</h1>
      <Suspense fallback={null}>
        <ProfileFinishBanner />
      </Suspense>
      <Suspense fallback={<InterestsBoardSkeleton />}>
        <InterestsReady only={only} page={page} feedback={feedback} />
      </Suspense>
    </div>
  );
}

async function InterestsReady({
  only,
  page,
  feedback,
}: {
  only?: SectionId;
  page: number;
  feedback?: ReturnType<typeof interestFeedback>;
}) {
  const { supabase, user } = await getAuth();
  if (!supabase || !user) {
    const next = only ? `/app/interests?s=${only}` : "/app/interests";
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const working = await requireWorkingProfile(supabase, me);
  const myId = working.id;
  const workingStatus = workingProfileStatus(working);
  const lockKind = listingLockKind(workingStatus);
  const holdLocked = workingStatus === "on_hold";
  after(() => expireStaleInterestsForMember(working.id));

  if (lockKind) {
    return <ListingLockPanel kind={lockKind} surface="interests" />;
  }

  return (
    <>
      {feedback ? (
        <p className={`browse-flash${feedback.warn ? " is-warn" : ""}`} role={feedback.warn ? "alert" : "status"}>
          {feedback.message}{" "}
          {feedback.profileLink ? <Link href={`/app/profiles/${myId}`}>Open profile</Link> : null}
        </p>
      ) : null}
      <LikesSeen />
      <InterestsBoardSection
        only={only}
        page={page}
        meId={me.id}
        myId={myId}
        db={supabase}
        holdLocked={holdLocked}
        marriageLocked={false}
      />
    </>
  );
}

function InterestsBoardSkeleton() {
  return (
    <div className="sx-feed" aria-busy="true" aria-label="Loading interests">
      <div className="sx-empty is-compact"><h3>Loading interests…</h3></div>
    </div>
  );
}

async function InterestsBoardSection({
  only,
  page,
  meId,
  myId,
  db,
  holdLocked,
  marriageLocked,
}: {
  only?: SectionId;
  page: number;
  meId: string;
  myId: string;
  db: NonNullable<Awaited<ReturnType<typeof getAuth>>["supabase"]>;
  holdLocked: boolean;
  marriageLocked: boolean;
}) {
  const mediaClient = createServiceClient() ?? db;

  const loadInterests = (direction: "to_profile_id" | "from_profile_id") =>
    collectInterestRows<InterestRow>(async (from, to) => {
      const read = <Columns extends string,>(columns: Columns) => db.from("interests").select(columns).eq(direction, myId)
        .order("created_at", { ascending: false }).order("id").range(from, to);
      const base = "id, created_at, from_profile_id, to_profile_id, status, responded_at";
      const rich = await read(`${base}, decline_reason`);
      return rich.error && isMissingColumnError(rich.error, "decline_reason") ? read(base) : rich;
    }, 60, 60);

  // All list queries in one wave so tabs are not gated on a waterfall.
  const [rec, sen, archivedQuery, viewsResult, visitsResult, blocks] = await Promise.all([
    loadInterests("to_profile_id"),
    loadInterests("from_profile_id"),
    collectInterestRows((from, to) => db
      .from("interest_archive")
      .select("id, interest_id, from_profile_id, to_profile_id, from_user_id, to_user_id, from_name, to_name, created_at, closed_at")
      .or(archiveInterestScope(meId, myId))
      .order("closed_at", { ascending: false }).order("id").range(from, to), 40, 40),
    collectInterestRows((from, to) => db
      .from("profile_views").select("viewer_profile_id, viewed_at").eq("viewed_profile_id", myId)
      .order("viewed_at", { ascending: false }).order("viewer_profile_id").range(from, to), INTEREST_VIEW_HISTORY_MAX, INTEREST_VIEW_HISTORY_MAX),
    collectInterestRows((from, to) => db
      .from("profile_views").select("viewed_profile_id, viewed_at").eq("viewer_profile_id", myId)
      .order("viewed_at", { ascending: false }).order("viewed_profile_id").range(from, to), INTEREST_VIEW_HISTORY_MAX, INTEREST_VIEW_HISTORY_MAX),
    loadInterestBlocks(mediaClient, myId),
  ]);
  const canShow = (id: string) => !blocks.error && id !== myId && !blocks.blocked.has(id);
  const views = viewsResult.data.filter((v) => canShow(v.viewer_profile_id));
  const visits = visitsResult.data.filter((v) => canShow(v.viewed_profile_id));
  const received = rec.data.filter((i) => canShow(i.from_profile_id));
  const sent = sen.data.filter((i) => canShow(i.to_profile_id));
  const otherIds = [...new Set([
    ...received.map((i) => i.from_profile_id),
    ...sent.map((i) => i.to_profile_id),
    ...views.map((v) => v.viewer_profile_id),
    ...visits.map((v) => v.viewed_profile_id),
  ])];

  // Light status lookup for every counterpart; full cards load only for the visible page.
  const lightStatus = await collectInterestBatches<{ id: string; status?: string | null }>(otherIds, (batch) =>
    db.from("profiles").select("id, status").in("id", batch));
  const statusMap = new Map(lightStatus.data.map((profile) => [profile.id, profile.status]));
  const listed = (id: string) => isListedProfileStatus(statusMap.get(id));
  let profileMap = new Map<string, ProfileSnap>();
  let photoLists = new Map<string, string[]>();

  const loadProfiles = (ids: string[]) => collectInterestBatches<ProfileSnap>(ids, async (batch) => {
    const rich = await db.from("profiles")
      .select("id, subject_full_name, status, date_of_birth, current_city, current_state, native_state, hide_photo_until_accept, height_cm, qualification, occupation, religions(name), communities(name)")
      .in("id", batch);
    if (!rich.error) return rich;
    const basic = await db.from("profiles").select("id, subject_full_name, status, hide_photo_until_accept").in("id", batch);
    if (!basic.error) return basic;
    return db.from("profiles").select("id, subject_full_name, status").in("id", batch);
  });
  const loadPhotos = (ids: string[]) => collectInterestBatches(ids, async (batch) => {
    const read = <Columns extends string,>(columns: Columns, primaryOnly: boolean) => {
      const query = mediaClient.from("media").select(columns).eq("kind", "photo").eq("status", "approved")
        .in("profile_id", batch).order("created_at").order("id").limit(batch.length * 3);
      return primaryOnly ? query.eq("is_primary", true) : query;
    };
    const rich = await read("profile_id, storage_path, is_primary", true);
    if (rich.error && isMissingColumnError(rich.error, "is_primary")) {
      return read("profile_id, storage_path", false);
    }
    if (!rich.error && (rich.data?.length ?? 0) > 0) return rich;
    return read("profile_id, storage_path, is_primary", false);
  });

  function otherId(row: InterestRow) {
    return row.to_profile_id === myId ? row.from_profile_id : row.to_profile_id;
  }

  function resolveStatus(row: InterestRow): InterestStatus {
    if (!listed(otherId(row))) return "deleted";
    return effectiveInterestStatus(row.status, row.created_at);
  }

  const live = [...received, ...sent];
  const statuses = new Map(live.map((row) => [row.id, resolveStatus(row)]));
  const rowStatus = (row: InterestRow) => statuses.get(row.id) ?? "deleted";
  const acceptedPartnerIds = new Set(
    live.filter((row) => rowStatus(row) === "accepted").map(otherId),
  );
  const photoPrivacy = (id: string) => interestPhotoVisibility(profileMap.get(id), acceptedPartnerIds.has(id));

  function cardFor(
    profileId: string,
    extra: {
      id: string;
      when: string;
      whenLabel?: string;
      status?: string;
      reason?: string | null;
      openable?: boolean;
    },
  ): InboxNote {
    const profile = profileMap.get(profileId);
    const other = isListedProfileStatus(profile?.status) ? profile : undefined;
    const { visible, held } = photoPrivacy(profileId);
    const photoUrls = visible
      ? (photoLists.get(profileId) ?? []).map((path) => thumbMediaUrl(path)).filter((url): url is string => Boolean(url))
      : [];
    const age = other?.date_of_birth ? yearsFromDob(other.date_of_birth) : null;
    const height = typeof other?.height_cm === "number" ? formatHeightImperial(other.height_cm) : null;
    const open = Boolean(other && (!extra.status || extra.openable));
    return {
      id: extra.id,
      name: displayFirstName(profile?.subject_full_name ?? "Removed profile"),
      when: extra.when,
      whenLabel: extra.whenLabel,
      profileId: open ? profileId : undefined,
      // Under-review peers stay openable; only blocked/closed counterparts stay locked here.
      profileInReview: false,
      href: open ? profileOpenHref(profileId, "likes") : undefined,
      status: extra.status,
      photoUrl: photoUrls[0] ?? null,
      photoUrls,
      photoHidden: held,
      age: age != null ? `${age} yrs` : null,
      height,
      religion: nestedName(other?.religions),
      community: nestedName(other?.communities),
      city: other?.current_city ?? null,
      state: other?.current_state || other?.native_state || null,
      education: other?.qualification ?? null,
      occupation: other?.occupation ?? null,
      reason: extra.reason ?? null,
    };
  }

  type Entry = { profileId?: string; card: () => InboxNote };
  const openEntry = (row: InterestRow, sentByMe: boolean): Entry => {
    const expired = rowStatus(row) === "expired";
    const at = expired ? (row.responded_at ?? row.created_at) : row.created_at;
    return {
      profileId: otherId(row),
      card: () => cardFor(otherId(row), {
        id: row.id,
        when: formatInboxWhen(at),
        whenLabel: expired ? "Expired" : sentByMe ? "Sent" : "Received",
        status: expired ? interestStatusLabel("expired") : undefined,
        reason: expired
          ? interestHistoryReason("expired", { sentByMe })
          : interestExpireHint(row.created_at),
        openable: true,
      }),
    };
  };
  const isOpen = (row: InterestRow) => {
    const status = rowStatus(row);
    return status === "pending" || status === "expired";
  };
  const accepted = live
    .filter((row) => rowStatus(row) === "accepted")
    .map((row) => ({ row, id: row.id, at: row.responded_at ?? row.created_at }))
    .sort(newestInterestFirst);
  const liveHistory = live.filter((row) => isHistoryStatus(rowStatus(row)));
  const liveIds = new Set(live.map((row) => row.id));
  const archivedIds = new Set<string>();
  const archivedHistory = archivedQuery.data.flatMap((row) => {
    const other = archiveCounterpart(row, meId, myId);
    if (!other || blocks.error || (other.id && !canShow(other.id))) return [];
    const id = row.interest_id ?? row.id;
    if (liveIds.has(id) || archivedIds.has(id)) return [];
    archivedIds.add(id);
    const at = row.closed_at || row.created_at;
    const sentByMe = row.from_profile_id === myId && row.from_user_id === meId;
    return [{
      at,
      id,
      entry: {
        card: (): InboxNote => ({
          id,
          name: displayFirstName(other.name || "Removed profile"),
          when: formatInboxWhen(at),
          status: interestStatusLabel("deleted"),
          reason: interestHistoryReason("deleted", { sentByMe }),
        }),
      } as Entry,
    }];
  });
  const history = [
    ...liveHistory.map((row) => {
      const at = row.responded_at ?? row.created_at;
      const status = rowStatus(row);
      const sentByMe = row.from_profile_id === myId;
      return {
        at,
        id: row.id,
        entry: {
          profileId: otherId(row),
          card: () => cardFor(otherId(row), {
            id: row.id,
            when: formatInboxWhen(at),
            status: interestStatusLabel(status),
            reason: interestHistoryReason(status, { sentByMe, declineReason: row.decline_reason }),
          }),
        } as Entry,
      };
    }),
    ...archivedHistory,
  ].sort(newestInterestFirst);
  const viewEntry = (profileId: string, viewedAt: string, whenLabel: string): Entry => ({
    profileId,
    card: () => cardFor(profileId, { id: profileId, when: formatInboxWhen(viewedAt), whenLabel }),
  });

  const entries: Record<SectionId, Entry[]> = {
    received: received.filter(isOpen).map((row) => openEntry(row, false)),
    sent: sent.filter(isOpen).map((row) => openEntry(row, true)),
    accepted: accepted.map(({ row, at }) => ({
      profileId: otherId(row),
      card: () => cardFor(otherId(row), { id: row.id, when: formatInboxWhen(at), whenLabel: "Accepted" }),
    })),
    history: history.map(({ entry }) => entry),
    viewed: views.filter((v) => listed(v.viewer_profile_id)).map((v) => viewEntry(v.viewer_profile_id, v.viewed_at, "Viewed you")),
    visited: visits.filter((v) => listed(v.viewed_profile_id)).map((v) => viewEntry(v.viewed_profile_id, v.viewed_at, "You viewed")),
  };
  const counts = Object.fromEntries(SECTIONS.map((item) => [item.id, entries[item.id].length])) as Record<SectionId, number>;
  const active = pickDefaultInterestSection(counts, only);
  const current = Math.min(Math.max(1, page), pageCount(counts[active], DISCOVER_PAGE_SIZE));
  const visible = pageItems(entries[active], current, DISCOVER_PAGE_SIZE);
  const visibleIds = [...new Set(visible.flatMap((entry) => (entry.profileId ? [entry.profileId] : [])))];
  const [profiles, photos] = await Promise.all([loadProfiles(visibleIds), loadPhotos(visibleIds)]);
  profileMap = new Map(profiles.data.map((profile) => [profile.id, profile]));
  photoLists = interestPhotoAlbums(photos.data);
  const cards = visible.map((entry) => entry.card());
  const trailHrefs = entries[active].flatMap((entry) => (entry.profileId ? [`/browse/${entry.profileId}?from=likes`] : []));
  const incompleteLoad = [rec, sen, archivedQuery, viewsResult, visitsResult, lightStatus, profiles, photos, blocks].some((result) => result.error);

  return (
    <>
      {incompleteLoad ? (
        <p className="browse-flash is-warn" role="status">Some interests couldn’t be loaded. Refresh to try again.</p>
      ) : null}
      <InboxBoard
        key={myId}
        holdLocked={holdLocked}
        marriageLocked={marriageLocked}
        holdProfileHref={`/app/profiles/${myId}`}
        only={active}
        counts={counts}
        trailHrefs={trailHrefs}
        page={current}
        received={active === "received" ? cards : []}
        sent={active === "sent" ? cards : []}
        accepted={active === "accepted" ? cards : []}
        history={active === "history" ? cards : []}
        viewed={active === "viewed" ? cards : []}
        visited={active === "visited" ? cards : []}
      />
    </>
  );
}
