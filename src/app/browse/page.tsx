import { SafetyFlash } from "@/app/browse/safety-flash";
import { BrowseClient } from "@/app/browse/browse-client";
import type { BrowseCardNote } from "@/app/browse/browse-card";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { parseBrowseFilters } from "@/lib/match/browse-filters";
import {
  browseRank,
  PREFERENCE_POINTS,
  preferencePoints,
  emptyBrowseBuckets,
  mergeSmartPicks,
  parseBrowseView,
  type BrowseScoreRow,
  type BrowseView,
} from "@/lib/match/browse-match";
import { kmApart, nearbyLabel, sameCommunity } from "@/lib/geo/city-distance";
import { inboxLastOnline, publicMediaUrl } from "@/lib/match/inbox-card";
import { hiddenFromViewer } from "@/lib/match/hide-from";
import { effectiveInterestStatus, isHistoryStatus } from "@/lib/match/interest-status";
import {
  BROWSE_LIST_LIMIT,
  BROWSE_PROFILE_SELECT,
  BROWSE_PROFILE_SELECT_STAR,
  loadBrowsePhotoMap,
  loadBrowsePhotoLists,
} from "@/lib/match/browse-query";
import {
  activityTier,
  incomeRank,
  isSubscribedRow,
  sortByPriority,
  UNKNOWN_NEARBY_KM,
  type BrowsePriority,
} from "@/lib/match/browse-priority";
import { subscribedOwnerIds } from "@/lib/desk/look-cards";
import { yearsFromDob } from "@/lib/profile/completeness";
import { loadFaithCatalog } from "@/lib/profile/load-form-lists";
import { formatHeightImperial, matchSelfFromProfile } from "@/lib/profile/match-compare";
import { ownerGateLine } from "@/components/owner-gate";
import { canSearchFamilies, oppositeType, type ProfileType } from "@/lib/profile/visibility";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { syncSingleActiveProfile, workingProfileId } from "@/lib/profile/working-profile";
import { displayFirstName, profileKindLabel } from "@/lib/profile/options";
import { fetchAdminUserIds } from "@/lib/desk/admin-ids";
import { createServiceClient } from "@/lib/supabase/server";
import { timed } from "@/lib/perf";
import { profileOpenHref } from "@/lib/ui/dismiss";

function nestedName(value: unknown): string | null {
  if (Array.isArray(value) && value[0] && typeof value[0] === "object" && value[0] && "name" in value[0]) {
    return String((value[0] as { name: unknown }).name);
  }
  if (value && typeof value === "object" && "name" in value) {
    return String((value as { name: unknown }).name);
  }
  return null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function cardFromRow(
  row: Record<string, unknown>,
  photoMap: Map<string, string>,
  photoLists: Map<string, string[]>,
  now: number,
  paid: boolean,
  photoHidden = false,
): BrowseCardNote {
  const community = nestedName(row.communities);
  const age = typeof row.date_of_birth === "string" ? yearsFromDob(row.date_of_birth) : null;
  const height = typeof row.height_cm === "number" ? formatHeightImperial(row.height_cm) : null;
  return {
    id: String(row.id),
    href: profileOpenHref(String(row.id), "discover"),
    name: displayFirstName(typeof row.subject_full_name === "string" ? row.subject_full_name : "Profile"),
    photoUrl: photoHidden ? null : publicMediaUrl(photoMap.get(String(row.id)) ?? photoLists.get(String(row.id))?.[0]),
    photoUrls: photoHidden
      ? []
      : (photoLists.get(String(row.id)) ?? [])
          .map((path) => publicMediaUrl(path))
          .filter((url): url is string => Boolean(url))
          .slice(0, row.status === "pending_review" ? 1 : 3),
    photoHidden,
    lastOnline: inboxLastOnline(
      Boolean(row.hide_last_seen),
      typeof row.last_seen_at === "string" ? row.last_seen_at : null,
      now,
      typeof row.status === "string" ? row.status : "active",
    ),
    age: age != null ? `${age} yrs` : null,
    height,
    religion: nestedName(row.religions),
    community,
    city: asText(row.current_city),
    state: asText(row.current_state) || asText(row.native_state),
    education: row.status === "pending_review" ? null : asText(row.qualification),
    occupation: row.status === "pending_review" ? null : asText(row.occupation),
    date_of_birth: asText(row.date_of_birth),
    current_country: asText(row.current_country),
    diet: asText(row.diet),
    profile_type: asText(row.profile_type),
    income_band: row.status === "pending_review" ? null : asText(row.income_band),
    reviewing: row.status === "pending_review",
    created_at: asText(row.created_at),
    subscribed: paid,
    complete: row.is_complete === true,
    score: null,
  };
}

export async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    page?: string;
    view?: string;
    age_min?: string;
    age_max?: string;
    country?: string;
    state?: string;
    city?: string;
    religion?: string;
    community?: string;
    lifestyle?: string;
    education?: string;
    income?: string;
    all?: string;
    filterPage?: string;
    safety?: string;
  }>;
}) {
  const params = await searchParams;
  const filters = parseBrowseFilters(params);
  const view = parseBrowseView(params.view);
  const { error } = params;
  const { supabase, user } = await getAuth();
  const faithPromise = loadFaithCatalog();

  let notice: string | null = null;
  let lookNote: string | null = null;
  let lookingFor: string | null = null;
  let mine: Record<string, unknown> | null = null;
  const catalog: Record<string, BrowseCardNote> = {};
  const lists = emptyBrowseBuckets<BrowseScoreRow>();
  const viewNotes: Partial<Record<BrowseView, string>> = {};
  const showAll = params.all === "1";
  const resultPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  let resultTotal = 0;

  if (!supabase || !user) {
    notice = "Sign in and create a profile to search.";
  } else {
    const me = await timed("ensureAppUser", ensureAppUser(supabase, user));
    const listed = me ? await listOwnProfiles(supabase, me.id) : [];
    const mineId = me ? workingProfileId(me.active_profile_id, listed.map((row) => row.id)) : null;
    if (!me || (!listed.length && !mineId)) {
      notice = "Create a profile first, then search.";
    } else if (listed.length > 1 && !mineId) {
      notice = "Choose a bride or groom on Home first. Discover lists that one profile only.";
    } else if (!mineId) {
      notice = "Create a profile first, then search.";
    } else {
      if (listed.length === 1) {
        await syncSingleActiveProfile(supabase, me.id, me.active_profile_id, mineId);
      }
      const db = supabase as unknown as {
        from: (table: string) => {
          select: (cols: string) => {
            in: (
              col: string,
              values: string[],
            ) => {
              neq: (col: string, value: string) => {
                order: (
                  col: string,
                  opts: { ascending: boolean },
                ) => {
                  limit: (n: number) => Promise<{
                    data: Record<string, unknown>[] | null;
                    error: { message?: string } | null;
                  }> & {
                    eq: (
                      col: string,
                      value: string,
                    ) => Promise<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>;
                  };
                };
              };
            };
            eq: (col: string, value: string) => {
              maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message?: string } | null }>;
              neq: (col: string, value: string) => {
                order: (
                  col: string,
                  opts: { ascending: boolean },
                ) => {
                  limit: (n: number) => Promise<{
                    data: Record<string, unknown>[] | null;
                    error: { message?: string } | null;
                  }> & {
                    eq: (
                      col: string,
                      value: string,
                    ) => Promise<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>;
                  };
                };
              };
              in: (
                col: string,
                values: string[],
              ) => Promise<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>;
              order: (
                col: string,
                opts: { ascending: boolean },
              ) => {
                limit: (n: number) => Promise<{
                  data: { viewer_profile_id: string; viewed_profile_id: string; viewed_at: string }[] | null;
                }>;
              };
            };
          };
        };
      };
      const mineSlim = await db.from("profiles").select(BROWSE_PROFILE_SELECT).eq("id", mineId).maybeSingle();
      mine =
        mineSlim.data ??
        (await db.from("profiles").select(BROWSE_PROFILE_SELECT_STAR).eq("id", mineId).maybeSingle())
          .data;
      if (!mine) {
        notice = "Create a profile first, then search.";
      } else if (!canSearchFamilies(mine.status as string | undefined) && mine.status !== "on_hold") {
        notice = "This profile cannot search right now.";
      } else {
        const want =
          mine.profile_type === "vadhu" || mine.profile_type === "vara"
            ? oppositeType(mine.profile_type as ProfileType)
            : null;
        lookingFor = want ? profileKindLabel(want) : null;
        if (mine.status === "on_hold") {
          lookNote = null;
        }
        const mediaClient = createServiceClient() ?? supabase;
        const mineId = String(mine.id);
        const blocksReady = Promise.all([
          mediaClient.from("member_blocks").select("blocker_profile_id, blocked_profile_id").eq("blocker_profile_id", mineId).order("created_at", { ascending: false }).limit(100),
          mediaClient.from("member_blocks").select("blocker_profile_id, blocked_profile_id").eq("blocked_profile_id", mineId).order("created_at", { ascending: false }).limit(100),
        ]);
        const interestsReady = Promise.all([
          db.from("interests").select("from_profile_id, to_profile_id, status, created_at, decline_reason").eq("from_profile_id", mineId).order("created_at", { ascending: false }).limit(200),
          db.from("interests").select("from_profile_id, to_profile_id, status, created_at, decline_reason").eq("to_profile_id", mineId).order("created_at", { ascending: false }).limit(200),
        ]);
        // One database call (supabase/migrations/058_browse_bundle.sql); falls back to the older multi-call path.
        const rpc = await timed(
          "browse_bundle",
          (
            supabase as unknown as {
              rpc: (
                fn: string,
                args: Record<string, unknown>,
              ) => Promise<{ data: unknown; error: { message?: string } | null }>;
            }
          ).rpc("browse_bundle", { p_mine: mineId, p_want: want, p_limit: BROWSE_LIST_LIMIT }),
        );
        const bundle = showAll
          ? null
          : !rpc.error && rpc.data && typeof rpc.data === "object"
            ? (rpc.data as { rows: Record<string, unknown>[] })
            : null;
        const city = String(mine.current_city ?? "").trim();
        const state = String(mine.current_state ?? "").trim();
        const communityId = String(mine.community_id ?? "").trim();
        const legacy = async () => {
        const listQuery = async (cols: string) => {
          const from = (resultPage - 1) * 10;
          let filtered = mediaClient
            .from("profiles")
            .select(cols, showAll ? { count: "exact" } : undefined)
            .in("status", ["active", "pending_review"])
            .neq("id", mineId)
            .order("updated_at", { ascending: false });
          if (want) filtered = filtered.eq("profile_type", want);
          if (showAll && view === "nearby") {
            if (city) filtered = filtered.ilike("current_city", city);
            else if (state) filtered = filtered.ilike("current_state", state);
          }
          if (showAll && view === "community" && communityId) filtered = filtered.eq("community_id", communityId);
          const result = showAll
            ? await filtered.range(from, from + 9)
            : await filtered.limit(BROWSE_LIST_LIMIT);
          if (showAll) resultTotal = result.count ?? resultTotal;
          return result as { data: Record<string, unknown>[] | null; error: { message?: string } | null };
        };
        const adminPromise =
          me.role === "admin" ? Promise.resolve(new Set<string>()) : fetchAdminUserIds(mediaClient as never);
        const listPromise = listQuery(BROWSE_PROFILE_SELECT).then((result) =>
          result.error ? listQuery(BROWSE_PROFILE_SELECT_STAR) : result,
        );
        const [listData, adminIds] = await Promise.all([
          listPromise,
          adminPromise,
        ]);
        return { listData, adminIds };
        };
        const loaded = bundle
          ? {
              listData: {
                data: bundle.rows.filter((row) => row.is_extra !== true) as Record<string, unknown>[] | null,
                error: null as { message?: string } | null,
              },
              adminIds: new Set<string>(),
            }
          : await legacy();
        const { listData, adminIds } = loaded;
        if (listData.error) {
          notice = "Matches could not load just now. Please try again shortly.";
        } else {
          const rows = listData.data ?? [];
          const myPlace = { city: asText(mine.current_city), state: asText(mine.current_state) };
          const myCountry = asText(mine.current_country);
          const myCommunity = nestedName(mine.communities);
          if (!myPlace.city && !myPlace.state && !myCountry) {
            viewNotes.nearby = "Add your current city on the profile to see profiles within 100 km.";
          }
          if (!myCommunity) {
            viewNotes.community = "Add your community on the profile to use this list.";
          }
          const [blockedByMe, blockedMe] = await blocksReady;
          const blockRows = [...(blockedByMe.data ?? []), ...(blockedMe.data ?? [])] as unknown as {
            blocker_profile_id: string;
            blocked_profile_id: string;
          }[];
          const blockedIds = new Set(
            (blockRows ?? []).map((block) =>
              block.blocker_profile_id === mineId ? String(block.blocked_profile_id) : String(block.blocker_profile_id),
            ),
          );
          const [sentClosed, receivedClosed] = await interestsReady;
          const closedIds = new Set<string>();
          const interestNotes = new Map<string, string>();
          for (const row of [...(sentClosed.data ?? []), ...(receivedClosed.data ?? [])] as {
            from_profile_id?: string;
            to_profile_id?: string;
            status?: string;
            created_at?: string;
            decline_reason?: string | null;
          }[]) {
            const status = effectiveInterestStatus(row.status, row.created_at ?? "");
            if (!isHistoryStatus(status)) continue;
            const from = String(row.from_profile_id ?? "");
            const other = from === mineId ? row.to_profile_id : row.from_profile_id;
            if (!other) continue;
            closedIds.add(String(other));
            const reason = typeof row.decline_reason === "string" ? row.decline_reason.trim() : "";
            const line =
              status === "declined"
                ? from === mineId
                  ? reason
                    ? `Declined your request. ${reason}`
                    : "Declined your request."
                  : "You declined this request."
                : status === "expired"
                  ? "This request expired."
                  : "This request is closed.";
            if (!interestNotes.has(String(other))) interestNotes.set(String(other), line);
          }
          const hideQuery = await (db
            .from("profiles")
            .select("id, hide_from_communities, hide_from_cities")
            .in("id", rows.map((row) => String(row.id))) as unknown as Promise<{
            data: { id?: string; hide_from_communities?: unknown; hide_from_cities?: unknown }[] | null;
            error: { message?: string } | null;
          }>);
          const hiddenIds = new Set<string>();
          if (!hideQuery.error) {
            for (const row of hideQuery.data ?? []) {
              if (
                hiddenFromViewer(row, {
                  community: myCommunity,
                  city: myPlace.city,
                })
              ) {
                hiddenIds.add(String(row.id));
              }
            }
          }
          const keepHouse = (row: Record<string, unknown>) => {
            const status = String(row.status ?? "");
            const listed = !status || status === "active" || status === "pending_review";
            return (
            listed &&
            String(row.created_by) !== me.id &&
            !blockedIds.has(String(row.id)) &&
            !closedIds.has(String(row.id)) &&
            !hiddenIds.has(String(row.id)) &&
            (me.role === "admin" ||
              !(row.by_admin === true || adminIds.has(String(row.created_by))))
            );
          };
          const listed = rows.filter(keepHouse);
          const ownerIds = [...new Set(listed.map((row) => String(row.created_by ?? "")).filter(Boolean))];
          const paidRows =
            ownerIds.length > 0
              ? await (
                  mediaClient as unknown as {
                    from: (table: string) => {
                      select: (cols: string) => {
                        eq: (col: string, value: string) => {
                          in: (
                            col: string,
                            values: string[],
                          ) => Promise<{ data: { user_id?: string | null; ends_at?: string | null }[] | null }>;
                        };
                      };
                    };
                  }
                )
                  .from("memberships")
                  .select("user_id, ends_at")
                  .eq("status", "active")
                  .in("user_id", ownerIds)
              : { data: [] as { user_id?: string | null; ends_at?: string | null }[] };
          const paidOwners = subscribedOwnerIds(paidRows.data ?? []);
          const listedIds = listed.map((row) => String(row.id));
          const photoMap: Map<string, string> = bundle
            ? new Map(
                listed
                  .filter((row) => typeof row.photo_path === "string" && row.photo_path)
                  .map((row) => [String(row.id), String(row.photo_path)] as [string, string]),
              )
            : await loadBrowsePhotoMap(mediaClient, listedIds);
          const photoLists = bundle
            ? new Map(
                listed
                  .filter((row) => typeof row.photo_path === "string" && row.photo_path)
                  .map((row) => [String(row.id), [String(row.photo_path)]] as [string, string[]]),
              )
            : await loadBrowsePhotoLists(mediaClient, listedIds);
          if (bundle) {
            const missing = listedIds.filter((id) => !photoMap.has(id));
            if (missing.length) {
              const extra = await loadBrowsePhotoMap(mediaClient, missing);
              for (const [id, path] of extra) {
                photoMap.set(id, path);
                const current = photoLists.get(id) ?? [];
                if (!current.includes(path)) photoLists.set(id, [path, ...current].slice(0, 3));
              }
            }
          }
          for (const [id, path] of photoMap) {
            const current = photoLists.get(id) ?? [];
            if (path && !current.includes(path)) photoLists.set(id, [path, ...current].slice(0, 3));
          }
          const reviewingIds = new Set(
            listed.filter((row) => row.status === "pending_review").map((row) => String(row.id)),
          );
          for (const id of reviewingIds) {
            const current = photoLists.get(id) ?? [];
            if (current.length > 1) photoLists.set(id, current.slice(0, 1));
          }
          const [{ data: lockRows }, { data: tieRows }] = await Promise.all([
            mediaClient.from("profiles").select("id, hide_photo_until_accept").in("id", listedIds),
            supabase
              .from("interests")
              .select("from_profile_id, to_profile_id, status")
              .or(`from_profile_id.eq.${mineId},to_profile_id.eq.${mineId}`),
          ]);
          const photoLocked = new Map(
            (lockRows ?? []).map((row) => [String(row.id), (row as { hide_photo_until_accept?: boolean | null }).hide_photo_until_accept !== false]),
          );
          const photoOpen = new Set<string>();
          for (const tie of tieRows ?? []) {
            const from = String(tie.from_profile_id ?? "");
            const to = String(tie.to_profile_id ?? "");
            const other = from === mineId ? to : from;
            if (tie.status === "accepted" || (tie.status === "pending" && to === mineId)) photoOpen.add(other);
          }
          const now = Date.now();
          const self = mine as Record<string, unknown>;
          const mySelf = matchSelfFromProfile(self, {
            religion: nestedName(self.religions),
            community: myCommunity,
          });
          const priority = new Map<string, BrowsePriority>();
          const myAge = yearsFromDob(String(self.date_of_birth ?? ""));
          for (const row of listed) {
            const community = nestedName(row.communities);
            const theirSelf = matchSelfFromProfile(row, {
              religion: nestedName(row.religions),
              community,
            });
            const rowId = String(row.id);
            const card = cardFromRow(
              row,
              photoMap,
              photoLists,
              now,
              isSubscribedRow(row) || paidOwners.has(String(row.created_by)),
              photoLocked.get(rowId) === true && !photoOpen.has(rowId),
            );
            // One overall match % per profile (both directions), identical in every category.
            const mutual =
              preferencePoints(self, theirSelf) + preferencePoints(row, mySelf);
            card.matchPercent = Math.max(1, Math.min(100, Math.round((mutual / (2 * PREFERENCE_POINTS)) * 100)));
            card.interestNote = interestNotes.get(rowId) ?? null;
            catalog[card.id] = card;
            const theirAge = yearsFromDob(String(row.date_of_birth ?? ""));
            const km = kmApart(myPlace, { city: card.city, state: card.state });
            priority.set(card.id, {
              subscribed: isSubscribedRow(row) || paidOwners.has(String(row.created_by)),
              complete: row.is_complete === true,
              nearbyKm: km ?? UNKNOWN_NEARBY_KM,
              activity: activityTier(row.last_seen_at, Boolean(row.hide_last_seen), now),
              income: incomeRank(row.income_band),
              ageGap: theirAge != null && myAge != null ? Math.abs(theirAge - myAge) : 99,
            });
            lists.custom.push({ id: card.id, score: null });
            const samePlace = (a?: string | null, b?: string | null) =>
              Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
            const near =
              (km != null && km <= 100) ||
              (!myPlace.city && samePlace(myPlace.state, card.state)) ||
              (!myPlace.city && !myPlace.state && samePlace(myCountry, card.current_country));
            if (near) lists.nearby.push({ id: card.id, score: km != null && km <= 100 ? nearbyLabel(km) : myPlace.state ? "Same state" : "Same country" });
            if (sameCommunity(myCommunity, community)) {
              lists.community.push({ id: card.id, score: community ?? "Same community" });
            }
            (["fits", "prefers", "kundali"] as const).forEach((key) => {
              const rank = browseRank(key, self, row, mySelf, theirSelf);
              if (!rank.pass) return;
              lists[key].push({ id: card.id, score: rank.label });
            });
          }
          lists.smart = mergeSmartPicks(lists.fits, lists.prefers);
          (["smart", "kundali"] as BrowseView[]).forEach((key) => {
            lists[key].sort((a, b) => Number.parseInt(b.score ?? "0", 10) - Number.parseInt(a.score ?? "0", 10));
          });
          lists.nearby.sort((a, b) => {
            const ka = a.score === "Same city" ? 0 : Number.parseInt(a.score ?? "999", 10);
            const kb = b.score === "Same city" ? 0 : Number.parseInt(b.score ?? "999", 10);
            return ka - kb;
          });
          // Same priority order in every category; the list's own score/distance order breaks ties.
          (Object.keys(lists) as BrowseView[]).forEach((key) => {
            lists[key] = sortByPriority(lists[key], priority);
          });
        }
      }
    }
  }

  let ownerGate: string | null = null;
  if (supabase && mine && typeof mine.id === "string") {
    const { data: gate } = await supabase
      .from("profiles")
      .select("is_complete, phone_otp_verified_at")
      .eq("id", String(mine.id))
      .maybeSingle();
    ownerGate = ownerGateLine({
      mobile: !gate?.phone_otp_verified_at,
      details: gate?.is_complete !== true,
      held: mine.status === "on_hold",
    });
  }
  const faith = await faithPromise;

  return (
    <PageShell>
      <SafetyFlash code={params.safety} />
      <BrowseClient
        lookingFor={lookingFor}
        notice={notice}
        lookNote={lookNote}
        ownerGate={ownerGate}
        ownerHref={mine && typeof mine.id === "string" ? `/app/profiles/${String(mine.id)}` : "/app"}
        user={Boolean(user)}
        error={error}
        initialView={view}
        initialFilters={filters}
        catalog={catalog}
        lists={lists}
        viewNotes={viewNotes}
        religions={[...new Set(faith.religions.map((row) => row.name).filter(Boolean))]}
        communities={[...new Set(faith.communities.map((row) => row.name).filter(Boolean))]}
        fullResults={showAll}
        resultPage={showAll ? resultPage : undefined}
        resultPages={showAll ? Math.max(1, Math.ceil(resultTotal / 10)) : undefined}
        resultTotal={showAll ? resultTotal : undefined}
        filterPage={params.filterPage === "1"}
        fromProfile={
          mine
            ? {
                country: ["India", asText(mine.current_country), asText(mine.native_country)].filter(
                  (item): item is string => Boolean(item),
                ),
                state: [asText(mine.current_state), asText(mine.native_state)].filter(
                  (item): item is string => Boolean(item),
                ),
                city: [asText(mine.current_city), asText(mine.native_city)].filter(
                  (item): item is string => Boolean(item),
                ),
                religion: [nestedName(mine.religions)].filter((item): item is string => Boolean(item)),
                community: [nestedName(mine.communities)].filter((item): item is string => Boolean(item)),
                lifestyle: [asText(mine.diet)].filter((item): item is string => Boolean(item)),
                education: [asText(mine.qualification)].filter((item): item is string => Boolean(item)),
                income: [asText(mine.income_band)].filter((item): item is string => Boolean(item)),
              }
            : undefined
        }
      />
    </PageShell>
  );
}

export default BrowsePage;
