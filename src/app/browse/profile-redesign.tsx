"use client";

import { useMounted } from "@/lib/ui/use-mounted";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import Link from "next/link";
import { HardNavLink } from "@/components/hard-nav-link";
import { saveShortlist } from "@/app/app/profiles/actions";
import { MobileOtpField } from "@/app/app/profiles/mobile-otp-field";
import { SafetyProfileControl } from "@/app/app/safety/safety-profile-control";
import { BirdDock, type PeekChatNote } from "@/app/browse/bird-dock";
import { CompletenessMeter } from "@/app/app/profiles/completeness-meter";
import { KindMark } from "@/components/kind-mark";
import { LiveRefresh } from "@/components/live-refresh";
import { ownerGateLine, PROFILE_FINISH_LINE } from "@/components/owner-gate";
import { isPeerBlocked, mergePeerThread, readPeerThread } from "@/lib/match/peer-live";
import { visibleVerificationMarks } from "@/lib/verification/marks";
import { profileHoldReason } from "@/lib/profile/hold-reason";
import { otherProfileLocked } from "@/lib/profile/view-gate";
import { BackLink } from "@/components/back-link";
import { MediaMark } from "@/app/app/profiles/media-mark";
import { VideoPlayer, VoicePlayer } from "@/app/app/profiles/media-studio";
import { watermarkLine } from "@/lib/brand";
import { btnClose } from "@/lib/ui/classes";
import { ProfileSwipe } from "@/app/browse/profile-swipe";
import { CoupleMark, DetailTiles, ListingStatus, PlanLock, ReadyBanner, VideoThumb, type DetailGroup, type HopeItem } from "@/app/browse/profile-parts";
import { ContactPanel, HeldMark } from "@/app/browse/profile-contact-panel";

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
  const router = useRouter();
  const [shortlistMsg, setShortlistMsg] = useState<string | null>(null);
  const [listed, setListed] = useState(props.shortlisted);
  const mounted = useMounted();
  const shortlistGen = useRef(0);
  const toastTimer = useRef(0);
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


  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("safety");
    const contact = params.get("contact");
    const err = params.get("error");
    const accepted = params.get("accepted");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to an external event (URL, timer, storage or form result)
    if (code === "shortlisted") setShortlistMsg("Added to shortlist");
    if (code === "unshortlisted") setShortlistMsg("Removed from shortlist");
    if (code === "shortlist_error") setShortlistMsg("Could not update shortlist");
    if (err === "incomplete") setShortlistMsg("Fill every required detail first, then you can send a request or view contact.");
    if (accepted === "1") setShortlistMsg("Interest accepted. Profile unlocked.");
    if (contact === "1") {
      const left = props.contact?.left;
      setShortlistMsg(
        left == null ? "Contact shown." : `Contact shown · ${left} left.`,
      );
    }
    if (code || contact === "1" || err === "incomplete" || accepted === "1") {
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 3200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival to show the URL result
  }, []);

  function flashShortlist(text: string) {
    setShortlistMsg(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setShortlistMsg(null), 2200);
  }

  function onShortlistClick() {
    const next = !listed;
    const gen = ++shortlistGen.current;
    setListed(next);
    flashShortlist(next ? "Added to shortlist" : "Removed from shortlist");
    void saveShortlist(props.id, next).then((res) => {
      if (gen !== shortlistGen.current) return;
      if (!res.ok) {
        setListed(!next);
        flashShortlist("Could not update shortlist");
      }
    });
  }

  useEffect(() => {
    const open = lightbox !== null || videoOpen !== null;
    if (!open) return;
    const y = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    const scroller = document.querySelector(".discover-scrollport, .app-main");
    const scrollerY = scroller instanceof HTMLElement ? scroller.scrollTop : 0;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous || "";
      document.body.style.overflow = "";
      document.body.style.touchAction = "pan-y";
      if (scroller instanceof HTMLElement) {
        scroller.style.overflowY = "auto";
        scroller.style.touchAction = "pan-y";
        scroller.scrollTop = scrollerY;
      }
      const restore = () => {
        window.scrollTo(0, y);
        document.documentElement.scrollTop = y;
        document.body.scrollTop = y;
        if (scroller instanceof HTMLElement) scroller.scrollTop = scrollerY;
      };
      restore();
      window.requestAnimationFrame(restore);
    };
  }, [lightbox, videoOpen]);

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
      <header className={`pv-hero${props.own ? " is-own" : ""}`}>
        <KindMark type={props.profileType} className="pv-kind" />
        <div className="pv-intro">
          <p className="pv-kicker">{props.memberCode ? <span className="member-code">{props.memberCode}</span> : "Member"}</p>
          {props.outcomeNote ? <p className="pv-interest-tip">{props.outcomeNote}</p> : null}
          <h1>
            {props.name}
            {props.surname ? ` ${props.surname}` : ""}
            {props.house === "staff" ? (
              <span className="pv-house is-staff" title="Staff" aria-label="Staff">
                ★
              </span>
            ) : null}
            {props.house === "admin" ? (
              <span className="pv-house is-admin" title="Admin" aria-label="Admin">
                ♔
              </span>
            ) : null}
          </h1>
          <p className="pv-meta">
            <span>Created by: <strong>{props.creator.label}</strong></span>
            {props.creator.familyManaged ? <span>Family may reply</span> : null}
          </p>
          {props.own ? <ListingStatus status={props.listingStatus} needMobile={props.needMobile} /> : null}
          {props.lastSeen ? (
            <p className="pv-meta">
              <span className="pv-live">{props.lastSeen}</span>
            </p>
          ) : null}
        </div>
        {!props.preview && !props.own && props.user ? (
          <div className="pv-top-actions">
            <button
              type="button"
              className={`pv-ico-btn pv-short${listed ? " is-on" : ""}`}
              aria-label={listed ? "Shortlisted" : "Shortlist"}
              data-tip={listed ? "Shortlisted" : "Shortlist"}
              onClick={onShortlistClick}
            >
              {listed ? "♥" : "♡"}
            </button>
            <SafetyProfileControl
              icons
              profileId={props.id}
              returnTo={props.closeHref ?? "/browse"}
              name={props.name}
            />
          </div>
        ) : !props.preview && props.own && props.editHref ? (
          <div className="pv-top-actions is-own-tools">
            <HardNavLink href={props.editHref} className="pv-edit">
              Edit profile
            </HardNavLink>
            <Link href="/app/settings" className="pv-privacy">
              Privacy
            </Link>
          </div>
        ) : null}
        {(props.kundali?.total != null || props.kundaliHeld || props.kundaliUnavailable || (props.fitScore && props.fitScore.total > 0)) && !gate ? (
          <p className="pv-scores">
            {props.kundali?.total != null ? (
              <span className="pv-match-chip">
                Kundali {props.kundali.total}/{props.kundali.max ?? 36}
                {props.kundali.label ? ` · ${props.kundali.label}` : ""}
              </span>
            ) : props.kundaliHeld ? (
              <span className="pv-match-chip pv-match-chip-lock">
                Kundali <HeldMark tip={holdTip} />
              </span>
            ) : props.kundaliUnavailable ? (
              <span className="pv-match-chip" title="Date of birth alone is not enough. Kundali needs birth time, Rashi and Nakshatra on Faith & Kundali.">
                {props.kundaliUnavailableLabel || "Kundali needs birth time, Rashi & Nakshatra"}
              </span>
            ) : null}
            {props.fitScore && props.fitScore.total > 0 ? (
              <span className="pv-match-chip is-fit">
                Profile {props.fitScore.hit}/{props.fitScore.total}
                {` · ${Math.round((props.fitScore.hit / props.fitScore.total) * 100)}% fit`}
              </span>
            ) : null}
          </p>
        ) : null}
        {(() => {
          const shown = visibleVerificationMarks(props.verify ?? [], Boolean(props.own));
          if (!shown.length) return null;
          return (
            <div className="pv-verify-block">
              <ul className="pv-verify" aria-label="Verification">
                {shown.map((item) => {
                  const optionalOff = Boolean(item.optional && !item.on);
                  const state = item.on ? "verified" : optionalOff ? "optional" : "unverified";
                  return (
                    item.id === "mobile" && !item.on && props.own ? (
                      <li key={item.id} className="is-optional">
                        <button type="button" className="pv-identity-btn" onClick={() => setMobileOpen(true)}>
                          Mobile · verify
                        </button>
                      </li>
                    ) : optionalOff && props.own ? (
                      <li key={item.id} className="is-optional">
                        <Link href="/app/verification" className="pv-identity-btn">
                          Identity · optional
                        </Link>
                      </li>
                    ) : (
                      <li key={item.id} className={item.on ? "is-on" : "is-off"} aria-label={`${item.label} ${state}`}>
                        <span aria-hidden>{item.on ? "✓" : "✕"}</span>
                        {item.label}
                        <em>{state}</em>
                      </li>
                    )
                  );
                })}
              </ul>
            </div>
          );
        })()}
      </header>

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

        <aside className="pv-media-col">
          {props.own && props.readiness ? (
            <div className="pv-complete-dock">
              <CompletenessMeter
                profileId={props.id}
                mandatoryPct={props.readiness.mandatoryPct}
                overallPct={props.readiness.overallPct}
                mandatoryFilled={props.readiness.mandatoryFilled}
                mandatoryTotal={props.readiness.mandatoryTotal}
                overallFilled={props.readiness.overallFilled}
                overallTotal={props.readiness.overallTotal}
                pendingMandatory={props.readiness.pendingMandatory}
                pendingRecommended={props.readiness.pendingRecommended}
                withHouse={props.readiness.withHouse}
                mobileConfirmed={props.mobileConfirmed}
              />
            </div>
          ) : null}
          <p className="pv-media-title">
            <span className="pv-ico" aria-hidden>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            Photos
          </p>
          <div className="pv-media-strip">
            {props.photoHeld ? (
              <button type="button" className="pv-frame is-held" aria-describedby="pv-held-tip">
                <span>Hidden</span>
                <p id="pv-held-tip" className="pv-held-tip" role="tooltip">
                  {holdTip}
                </p>
              </button>
            ) : visiblePhotos.length ? (
              visiblePhotos.map((src, i) => (
                <button key={src + i} type="button" className="pv-frame" onClick={() => setLightbox(i)} aria-label={`Enlarge photo ${i + 1}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  {props.own && props.photoNote && i === 0 ? <em>Hidden</em> : null}
                </button>
              ))
            ) : !props.videoUrls?.length ? (
              <div className="pv-frame is-blank">{props.name.slice(0, 1)}</div>
            ) : null}
            {props.videoHeld ? (
              <button type="button" className="pv-frame is-held is-video" aria-describedby="pv-video-held-tip">
                <span className="pv-held-mark">
                  <b aria-hidden>▶</b>
                  Hidden
                </span>
                <p id="pv-video-held-tip" className="pv-held-tip" role="tooltip">
                  {holdTip}
                </p>
              </button>
            ) : null}
            {props.videoUrls?.map((src, i) => (
              <button key={src} type="button" className="pv-frame is-video" onClick={() => setVideoOpen(i)} aria-label={`Play video ${i + 1}`}>
                <VideoThumb src={src} />
                <span aria-hidden>▶</span>
              </button>
            ))}
          </div>
          {spark ? <div className="pv-spark-box">{spark}</div> : null}
          {props.contact && !props.preview ? (
            <ContactPanel profileId={props.id} contact={props.contact} />
          ) : props.preview && props.contact ? (
            <section className="pv-contact">
              <p className="pv-contact-title">
                <span className="pv-ico" aria-hidden>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M6 4h4l2 4-2 1a12 12 0 0 0 5 5l1-2 4 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z" />
                  </svg>
                </span>
                Contact details
              </p>
              <ul>
                <li>
                  <span>Mobile</span>
                  <strong>{props.contact.mobile || "Not on file"}</strong>
                </li>
                <li>
                  <span>Email</span>
                  <strong>{props.contact.email || "Not on file"}</strong>
                </li>
              </ul>
            </section>
          ) : null}
          {props.voiceUrls?.length ? (
            <PlanLock on={locked} href={lockHref} cta={lockCta} message={lockMessage}>
              <>
                {props.voiceUrls.map((src) => (
                  <VoicePlayer key={src} src={src} />
                ))}
              </>
            </PlanLock>
          ) : null}
          {!props.photoHeld && !visiblePhotos.length && !props.videoUrls?.length && !props.voiceUrls?.length ? (
            <p className="pv-media-empty">No photo, video or voice yet.</p>
          ) : null}
        </aside>
      </div>

      {mounted && mobileOpen
        ? createPortal(
            <div className="pv-mobile-pop" role="dialog" aria-modal="true" aria-label="Verify mobile" onClick={() => setMobileOpen(false)}>
              <div className="pv-mobile-sheet" onClick={(event) => event.stopPropagation()}>
                <p className="pv-mobile-crest" aria-hidden>✦</p>
                <p className="pv-mobile-kicker">WhatsApp</p>
                <p className="pv-mobile-title">Verify mobile</p>
                <p className="pv-mobile-line">Enter the number, then the code we send.</p>
                <MobileOtpField
                  profileId={props.id}
                  defaultMobile={props.mobileNumber ?? ""}
                  verified={false}
                  onVerified={() => {
                    setMobileOpen(false);
                    router.refresh();
                  }}
                />
                <button type="button" className="pv-identity-btn" onClick={() => setMobileOpen(false)}>
                  Close
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}

      {mounted && lightbox !== null && visiblePhotos[lightbox]
        ? createPortal(
            <div
              className="pv-lightbox is-photo"
              role="dialog"
              aria-modal="true"
              aria-label="Enlarged photo"
              onClick={() => setLightbox(null)}
            >
              <div className="pv-lightbox-stage" onClick={(event) => event.stopPropagation()}>
                <button
                  type="button"
                  className="pv-lightbox-nav"
                  onClick={() => setLightbox((i) => (i == null ? 0 : (i - 1 + visiblePhotos.length) % visiblePhotos.length))}
                  aria-label="Previous photo"
                >
                  ‹
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={visiblePhotos[lightbox]} alt={`${props.name} photo ${lightbox + 1}`} />
                <button
                  type="button"
                  className="pv-lightbox-nav is-next"
                  onClick={() => setLightbox((i) => (i == null ? 0 : (i + 1) % visiblePhotos.length))}
                  aria-label="Next photo"
                >
                  ›
                </button>
              </div>
              <button
                type="button"
                className={`pv-lightbox-close ${btnClose}`}
                onClick={(event) => {
                  event.stopPropagation();
                  setLightbox(null);
                }}
              >
              Close
            </button>
          </div>,
          document.body,
        )
      : null}

      {mounted && videoOpen !== null && props.videoUrls?.[videoOpen]
        ? createPortal(
            <div className="pv-lightbox is-video" role="dialog" aria-modal="true" aria-label="Video" onClick={() => setVideoOpen(null)}>
              <div className="pv-lightbox-video media-preview" onClick={(event) => event.stopPropagation()}>
                <VideoPlayer src={props.videoUrls[videoOpen]} autoPlay />
                <MediaMark line={watermarkLine(props.name)} />
              </div>
              <button type="button" className={`pv-lightbox-close ${btnClose}`} onClick={() => setVideoOpen(null)}>
                Close
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
