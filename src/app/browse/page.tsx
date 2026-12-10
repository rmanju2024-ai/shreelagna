import { BrowseClient, type DiscoverNotice } from "@/app/browse/browse-client";
import type { BrowseCardNote } from "@/app/browse/browse-card";
import { SafetyFlash } from "@/app/browse/safety-flash";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ownerGateLine } from "@/components/owner-gate";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { parseBrowseFilters } from "@/lib/match/browse-filters";
import { emptyBrowseBuckets, parseBrowseView, type BrowseScoreRow, type BrowseView } from "@/lib/match/browse-match";
import { DISCOVER_MINE_SELECT, loadDiscoverPhotos, parseDiscoverPage, type DiscoverFeedInfo, type DiscoverPageInfo } from "@/lib/match/browse-query";
import { browseName, browseSubscribed, browseText, discoverResults } from "@/lib/match/browse-results";
import { inboxLastOnlineNow, publicMediaUrl } from "@/lib/match/inbox-card";
import { timed } from "@/lib/perf";
import { yearsFromDob } from "@/lib/profile/completeness";
import { loadFaithCatalog } from "@/lib/profile/load-form-lists";
import { formatHeightImperial } from "@/lib/profile/match-compare";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { canBrowseDiscover, listingLockAccessCopy, listingLockKind, oppositeType } from "@/lib/profile/visibility";
import { syncSingleActiveProfile, workingProfileId } from "@/lib/profile/working-profile";
import { profileOpenHref } from "@/lib/ui/dismiss";
import { Suspense } from "react";
import { BrowseLoadingPanel } from "@/app/browse/loading";

function cardFromRow(
  row: Record<string, unknown> & { id: string },
  allowedPhotos: string[] | undefined,
  matchPercent: number | null,
): BrowseCardNote {
  const dob = browseText(row.date_of_birth);
  const age = dob ? yearsFromDob(dob) : null;
  const reviewing = row.status === "pending_review";
  const photoUrls = (reviewing ? [] : allowedPhotos ?? [])
    .map(publicMediaUrl)
    .filter((url): url is string => Boolean(url));
  return {
    id: row.id,
    href: profileOpenHref(row.id, "discover"),
    name: displayFirstName(browseText(row.subject_full_name) ?? "Profile"),
    photoUrl: photoUrls[0] ?? null,
    photoUrls,
    photoHidden: reviewing || allowedPhotos === undefined,
    lastOnline: inboxLastOnlineNow(row.hide_last_seen === true, browseText(row.last_seen_at), browseText(row.status)),
    age: age != null ? `${age} yrs` : null,
    height: typeof row.height_cm === "number" ? formatHeightImperial(row.height_cm) : null,
    religion: browseName(row.religions),
    community: browseName(row.communities),
    city: browseText(row.current_city),
    state: browseText(row.current_state) ?? browseText(row.native_state),
    education: reviewing ? null : browseText(row.qualification),
    occupation: reviewing ? null : browseText(row.occupation),
    profile_type: browseText(row.profile_type),
    reviewing,
    created_at: browseText(row.created_at),
    subscribed: browseSubscribed(row),
    complete: row.is_complete === true,
    score: null,
    matchPercent,
  };
}

function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Sync shell so refresh instantly shows one wait panel (not an empty scene). */
export default function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <PageShell>
      <Suspense fallback={<BrowseLoadingPanel />}>
        <BrowseBody searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function BrowseBody({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <>
      <SafetyFlash code={one(params.safety)} />
      <BrowseFeed params={params} />
    </>
  );
}

async function BrowseFeed({
  params,
}: {
  params: Record<string, string | string[] | undefined>;
}) {
  const filters = parseBrowseFilters(params);
  const view = parseBrowseView(params.view);
  const page = parseDiscoverPage(params.page);
  const showAll = one(params.all) === "1";
  const filterPage = one(params.filterPage) === "1";
  const { supabase, user } = await getAuth();

  let notice: string | null = null;
  let noticeKind: DiscoverNotice | undefined;
  let lookingFor: string | null = null;
  let mine: Record<string, unknown> | null = null;
  const catalog: Record<string, BrowseCardNote> = {};
  let lists = emptyBrowseBuckets<BrowseScoreRow>();
  let viewNotes: Partial<Record<BrowseView, string>> = {};
  let serverResults: DiscoverPageInfo | undefined;
  let feedInfo: DiscoverFeedInfo | undefined;
  let browseFaith: Awaited<ReturnType<typeof loadFaithCatalog>> | null = null;

  if (!supabase || !user) {
    noticeKind = "sign_in";
    notice = "Sign in and create a profile to search.";
  } else {
    const me = await timed("ensureAppUser", ensureAppUser(supabase, user));
    const listed = me ? await listOwnProfiles(supabase, me.id, { throwOnError: true }).catch(() => null) : null;
    const mineId = me && listed ? workingProfileId(me.active_profile_id, listed.map((row) => row.id)) : null;
    if (!me || listed === null) {
      noticeKind = "retry";
      notice = "We couldn’t load your account or profiles. Please try again.";
    } else if (!listed.length) {
      noticeKind = "new_profile";
      notice = "Create a profile first, then search.";
    } else if (!mineId) {
      noticeKind = "choose_profile";
      notice = "Choose a bride or groom on Home first. Discover lists that one profile only.";
    } else {
      const listedMine = listed.find((row) => row.id === mineId) ?? null;
      if (listed.length === 1) {
        await syncSingleActiveProfile(supabase, me.id, me.active_profile_id, mineId);
      }
      const minePromise: Promise<Record<string, unknown> | null> = (async () => {
        const owner = await supabase
          .from("profiles")
          .select(DISCOVER_MINE_SELECT)
          .eq("id", mineId)
          .maybeSingle();
        if (!owner.error) return owner.data as Record<string, unknown> | null;
        // Prefer the slim Discover select; fall back if a column drifts in production.
        const fallback = await supabase
          .from("profiles")
          .select("*, religions(name), communities(name)")
          .eq("id", mineId)
          .maybeSingle();
        return fallback.error ? null : fallback.data as Record<string, unknown> | null;
      })();
      if (!canBrowseDiscover(listedMine?.status)) {
        mine = await minePromise;
        noticeKind = "restricted";
        notice = (() => {
          const lockKind = listingLockKind(listedMine?.status);
          return lockKind ? listingLockAccessCopy(lockKind).discover : "This profile cannot search right now.";
        })();
      } else if (filterPage && !showAll) {
        // Filter editor only needs the working profile + faith lookups — skip match RPCs.
        const [opened, faithEarly] = await Promise.all([minePromise, loadFaithCatalog()]);
        mine = opened;
        if (!mine) {
          noticeKind = "retry";
          notice = "We couldn’t open your selected profile. Please try again.";
        } else {
          const want = mine.profile_type === "vadhu" || mine.profile_type === "vara"
            ? oppositeType(mine.profile_type) : null;
          lookingFor = want ? profileKindLabel(want) : null;
          browseFaith = faithEarly;
        }
      } else {
        const rpc = (fn: string, args: Record<string, unknown>) => supabase.rpc(fn, args);
        // Faith catalogue overlaps Discover RPCs so Filter can open without a second wait.
        const faithPromise = showAll ? Promise.resolve(null) : loadFaithCatalog();
        const result = await timed("discover_page", discoverResults({
          rpc, mineId, resolveMine: () => minePromise, filters, full: showAll || filterPage,
          showCustom: showAll, view, page,
        })).catch(() => null);
        mine = await minePromise;
        if (!mine) {
          noticeKind = "retry";
          notice = "We couldn’t open your selected profile. Please try again.";
        } else if (!result) {
          noticeKind = "retry";
          notice = "Matches could not load just now. Please try again shortly.";
        } else {
          const want = mine.profile_type === "vadhu" || mine.profile_type === "vara"
            ? oppositeType(mine.profile_type) : null;
          lookingFor = want ? profileKindLabel(want) : null;
          lists = result.lists;
          viewNotes = result.viewNotes;
          serverResults = result.info;
          feedInfo = result.feedInfo;
          const [photos, faithEarly] = await Promise.all([
            timed("discover_photos", loadDiscoverPhotos(rpc, mineId, [...result.cards.keys()])),
            faithPromise,
          ]);
          browseFaith = faithEarly;
          for (const [id, card] of result.cards) {
            catalog[id] = cardFromRow(card.row, photos.get(id), card.matchPercent);
          }
        }
      }
    }
  }

  const ownerGate = mine ? ownerGateLine({
    mobile: !mine.phone_otp_verified_at,
    details: mine.is_complete !== true,
    held: mine.status === "on_hold",
  }) : null;
  const faith = !notice ? browseFaith : null;

  return (
    <BrowseClient
      lookingFor={lookingFor}
      notice={notice}
      noticeKind={noticeKind}
      ownerGate={ownerGate}
      ownerHref={mine && typeof mine.id === "string" ? `/app/profiles/${mine.id}` : "/app"}
      user={Boolean(user)}
      error={one(params.error)}
      initialView={view}
      initialFilters={filters}
      catalog={catalog}
      lists={lists}
      viewNotes={viewNotes}
      serverResults={serverResults}
      feedInfo={feedInfo}
      religions={[...new Set(faith?.religions.map((row) => row.name).filter(Boolean))]}
      communities={[...new Set(faith?.communities.map((row) => row.name).filter(Boolean))]}
      fullResults={showAll}
      filterPage={filterPage}
      startOnFilter={!showAll && !filterPage && one(params.filter) === "1"}
      fromProfile={
        faith && mine
          ? {
              country: ["India", browseText(mine.current_country), browseText(mine.native_country)].filter(
                (item): item is string => Boolean(item),
              ),
              state: [browseText(mine.current_state), browseText(mine.native_state)].filter(
                (item): item is string => Boolean(item),
              ),
              city: [browseText(mine.current_city), browseText(mine.native_city)].filter(
                (item): item is string => Boolean(item),
              ),
              religion: [browseName(mine.religions)].filter((item): item is string => Boolean(item)),
              community: [browseName(mine.communities)].filter((item): item is string => Boolean(item)),
              lifestyle: [browseText(mine.diet)].filter((item): item is string => Boolean(item)),
              education: [browseText(mine.qualification)].filter((item): item is string => Boolean(item)),
              income: [browseText(mine.income_band)].filter((item): item is string => Boolean(item)),
            }
          : undefined
      }
    />
  );
}
