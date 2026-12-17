"use client";

import { useEffect, useState } from "react";
import { BirdDock, type PeekChatNote } from "@/app/browse/bird-dock";
import { LiveRefresh } from "@/components/live-refresh";
import { ownerGateLine, PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { isPeerBlocked, mergePeerThread, readPeerThread } from "@/lib/match/peer-live";
import { profileHoldReason } from "@/lib/profile/hold-reason";
import { otherProfileLocked } from "@/lib/profile/view-gate";
import { BackLink } from "@/components/back-link";
import { btnClose } from "@/lib/ui/classes";
import { ProfileSwipe } from "@/app/browse/profile-swipe";
import { CoupleMark, DetailTiles, ReadyBanner, type DetailGroup, type HopeItem } from "@/app/browse/profile-parts";
import { ProfileHero, ProfileMediaColumn, ProfileOverlays } from "@/app/browse/profile-sections";
import { HeldMark } from "@/app/browse/profile-contact-panel";
import { useModalScrollLock, useShortlistToast } from "@/app/browse/profile-hooks";

import type { CompletenessItem } from "@/lib/profile/completeness";
import type { InterestThread } from "@/lib/match/interest-status";

export type ProfileData = {
  id: string;
  name: string;
  surname?: string;
  creator: { label: string; familyManaged: boolean };
  age: number | null;
  place: string;
  lastSeen: string | null;
  photos: Array<{ storage_path: string }>;
  photoUrl: string | null;
  photoUrls?: string[];
  photoHeld?: boolean;
  photoNote?: string | null;
  videoHeld?: boolean;
  videoUrls?: string[];
  voiceUrls?: string[];
  memberCode?: string;
  profileType?: string | null;
  house?: "staff" | "admin";
  about?: string | null;
  familyAbout?: string | null;
  details?: DetailGroup[];
  matches?: string[];
  hope?: HopeItem[];
  fitScore?: { hit: number; total: number } | null;
  kundali?: {
    total?: number;
    max?: number;
    label?: string;
    summary?: string;
    parts?: { k: string; score: number; max: number; note?: string }[];
  } | null;
  kundaliHeld?: boolean;
  kundaliUnavailable?: boolean;
  kundaliUnavailableLabel?: string | null;
  shortlisted: boolean;
  own: boolean;
  listingStatus?: string | null;
  preview?: boolean;
  editHref?: string;
  user: unknown;
  interestId: string | null;
  thread: InterestThread;
  outcome?: "declined" | "expired" | "deleted" | null;
  outcomeNote?: string | null;
  canSend: boolean;
  needPlan: boolean;
  planLapsed?: boolean;
  needQuota: boolean;
  needMobile?: boolean;
  needDaily?: boolean;
  awaitingReview?: boolean;
  targetAwaitingReview?: boolean;
  needComplete?: boolean;
  viewerReadyPct?: number;
  pendingEssentials?: number;
  quotaLeft: number | null;
  quotaUsed?: number;
  quotaLimit?: number | null;
  dailyLeft?: number | null;
  daysLeft?: number;
  accessKind?: import("@/lib/membership/access").MembershipKind;
  contact?: {
    revealed: boolean;
    mobile: string;
    email: string;
    locked: boolean;
    accepted: boolean;
    needPlan: boolean;
    needInterest?: boolean;
    received?: boolean;
    needAccept?: boolean;
    counted: boolean;
    self?: boolean;
    canReveal: boolean;
    used: number;
    left: number | null;
    limit: number | null;
    needComplete?: boolean;
    awaitingReview?: boolean;
  };
  chat?: {
    myProfileId: string | null;
    threadId: string | null;
    notes: PeekChatNote[];
    live: boolean;
    name: string;
    photo: string | null;
    seen: string | null;
  };
  finishHref: string;
  readiness?: {
    mandatoryPct: number;
    overallPct: number;
    mandatoryFilled: number;
    mandatoryTotal: number;
    overallFilled: number;
    overallTotal: number;
    pendingMandatory: CompletenessItem[];
    pendingRecommended: CompletenessItem[];
    withHouse?: CompletenessItem[];
  } | null;
  verify?: Array<{ id: string; label: string; on: boolean }>;
  mobileConfirmed?: boolean;
  mobileNumber?: string;
  closeHref?: string;
  closeLabel?: string;
};

export function ProfileRedesign(props: ProfileData) {
  const { shortlistMsg, listed, onShortlistClick } = useShortlistToast(props.id, props.shortlisted, props.contact?.left);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [videoOpen, setVideoOpen] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const photos = props.photoUrls?.length ? props.photoUrls : props.photoUrl ? [props.photoUrl] : [];
  const liveThread = mergePeerThread(props.thread, readPeerThread(props.id, props.chat?.myProfileId));
  const peerBlocked = isPeerBlocked(props.id, props.chat?.myProfileId);
  const gate = props.preview
    ? false
    : otherProfileLocked({
        own: props.own,
        needComplete: props.needComplete,
        needPlan: props.needPlan,
      });
  const visiblePhotos = gate ? photos.slice(0, 1) : photos;
  const locked = gate;
  const holdTip = profileHoldReason({
    needComplete: props.needComplete,
    needPlan: props.needPlan,
    planLapsed: props.planLapsed,
    thread: liveThread,
  });
  const lockHref = props.needComplete ? props.finishHref : "/app/plans";
  const lockCta = props.needComplete
    ? "Finish my profile"
    : props.planLapsed
      ? "Renew plan"
      : "See plans";
  const lockMessage = props.needComplete && props.needPlan
    ? "Finish your profile and renew your plan to send interest, chat and see contact."
    : props.needComplete
    ? PROFILE_FINISH_LINE
    : props.planLapsed
      ? "Your plan has ended. Renew to send interest and see the full profile."
      : "Get a plan to see the full profile, photos, video and voice.";
  const personalDetails = (props.details ?? []).filter((group) => group.title === "Personal");
  const closedDetails = (props.details ?? []).filter((group) => group.title !== "Personal");
  const spark = !props.preview && !props.own && props.user && !peerBlocked ? (
    <BirdDock
      inline
      profileId={props.id}
      interestId={props.interestId}
      thread={liveThread}
      outcome={props.outcome}
      canSend={props.canSend}
      needPlan={props.needPlan}
      planLapsed={props.planLapsed}
      needQuota={props.needQuota}
      needMobile={props.needMobile}
      holdTip={!props.canSend && (props.needMobile || props.needComplete) ? ownerGateLine({ mobile: props.needMobile, details: props.needComplete }) ?? "" : ""}
      needDaily={props.needDaily}
      awaitingReview={props.awaitingReview}
      quotaLeft={props.quotaLeft}
      quotaUsed={props.quotaUsed}
      quotaLimit={props.quotaLimit}
      dailyLeft={props.dailyLeft}
      daysLeft={props.daysLeft}
      accessKind={props.accessKind}
      finishHref={props.finishHref}
      chat={props.chat}
    />
  ) : null;


  useModalScrollLock(lightbox !== null || videoOpen !== null);
  useEffect(() => {
    if (lightbox === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setLightbox(null);
      if (event.key === "ArrowRight") setLightbox((i) => (i == null ? i : (i + 1) % visiblePhotos.length));
      if (event.key === "ArrowLeft") setLightbox((i) => (i == null ? i : (i - 1 + visiblePhotos.length) % visiblePhotos.length));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, visiblePhotos.length]);

  return (
    <div className="pv-shell">
      {!props.preview && !props.own ? (
        <LiveRefresh tables={["interests", "member_blocks"]} debounceMs={80} />
      ) : null}
      {shortlistMsg ? <div className="pv-toast">{shortlistMsg}</div> : null}
      <nav className="pv-close-bar" aria-label="Leave profile">
        <BackLink
          fallback={props.own ? (props.closeHref ?? "/") : (props.closeHref ?? "/browse")}
          className={`pv-close ${btnClose}`}
          preferFallback={props.own}
        >
          {props.own ? "Close" : (props.closeLabel ?? "Close")}
        </BackLink>
        {!props.own && !props.preview ? (
          <ProfileSwipe profileId={props.id} disabled={lightbox !== null || videoOpen !== null} />
        ) : null}
      </nav>
      {peerBlocked ? (
        <p className="pv-staff-preview" role="status">
          Profile blocked. You will not see each other any more.
        </p>
      ) : null}
      {props.preview ? (
        <p className="pv-staff-preview" role="status">
          Staff preview · view only. This does not send a request, start a chat, or change their account.
        </p>
      ) : null}
      <ProfileHero props={props} listed={listed} gate={gate} holdTip={holdTip} onShortlistClick={onShortlistClick} onVerifyMobile={() => setMobileOpen(true)} />

      {gate ? (
        <ReadyBanner
          needComplete={Boolean(props.needComplete)}
          needPlan={Boolean(props.needPlan)}
          pct={props.viewerReadyPct ?? 0}
          pending={props.pendingEssentials ?? 0}
          finishHref={props.finishHref}
        />
      ) : props.targetAwaitingReview ? (
        <ReadyBanner
          needComplete={false}
          needPlan={false}
          targetAwaitingReview
          pct={props.viewerReadyPct ?? 0}
          pending={props.pendingEssentials ?? 0}
          finishHref={props.finishHref}
        />
      ) : null}

      {props.matches?.length && !gate ? (
        <div className="pv-match-banner" aria-label="Matching points">
          <span className="pv-match-kicker">
            <CoupleMark className="pv-couple" />
            Why this fits
          </span>
          <div className="pv-match-mask">
            <div className="pv-match-track">
              {[...props.matches, ...props.matches].map((item, i) => (
                <span key={`${item}-${i}`} className="pv-match-pill">
                  {item}
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="pv-layout">
        <div className="pv-main">
          {personalDetails.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">▣</span>
                <span>Personal</span>
              </div>
              <DetailTiles groups={personalDetails} mask={locked && !props.planLapsed} holdTip={holdTip} />
            </section>
          ) : null}

          {closedDetails.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">▣</span>
                <span>Education, family & more</span>
              </div>
              <DetailTiles groups={closedDetails} mask={locked && !props.planLapsed} holdTip={holdTip} />
            </section>
          ) : null}

          {props.hope?.length ? (
            <section className="pv-panel">
              <div className="pv-panel-head">
                <span className="pv-ico">
                  <CoupleMark className="pv-couple" />
                </span>
                <span>Partner preference</span>
                {props.fitScore && props.fitScore.total > 0 && !locked ? (
                  <em className="pv-hope-fit">
                    You match {props.fitScore.hit} of {props.fitScore.total}. A difference does not stop interest.
                  </em>
                ) : null}
              </div>
              <div className="pv-hope">
                {props.hope.map((item) => (
                  <div
                    key={item.k}
                    className={`pv-chip${locked ? "" : item.fit === true ? " is-yes" : item.fit === false ? " is-no" : ""}`}
                  >
                    <span>{item.k}</span>
                    {item.lock || locked ? <HeldMark tip={holdTip} /> : <strong>{item.v}</strong>}
                  </div>
                ))}
              </div>
            </section>
          ) : null}

        </div>

        <ProfileMediaColumn props={props} visiblePhotos={visiblePhotos} holdTip={holdTip} locked={locked} lockHref={lockHref} lockCta={lockCta} lockMessage={lockMessage} spark={spark} onOpenPhoto={setLightbox} onOpenVideo={setVideoOpen} />
      </div>

      <ProfileOverlays props={props} visiblePhotos={visiblePhotos} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} lightbox={lightbox} setLightbox={setLightbox} videoOpen={videoOpen} setVideoOpen={setVideoOpen} />
    </div>
  );
}
