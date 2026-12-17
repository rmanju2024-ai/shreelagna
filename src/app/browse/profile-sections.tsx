"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useMounted } from "@/lib/ui/use-mounted";
import { HardNavLink } from "@/components/hard-nav-link";
import { MobileOtpField } from "@/app/app/profiles/mobile-otp-field";
import { SafetyProfileControl } from "@/app/app/safety/safety-profile-control";
import { CompletenessMeter } from "@/app/app/profiles/completeness-meter";
import { KindMark } from "@/components/kind-mark";
import { visibleVerificationMarks } from "@/lib/verification/marks";
import { MediaMark } from "@/app/app/profiles/media-mark";
import { VideoPlayer, VoicePlayer } from "@/app/app/profiles/media-studio";
import { watermarkLine } from "@/lib/brand";
import { btnClose } from "@/lib/ui/classes";
import { ListingStatus, PlanLock, VideoThumb } from "@/app/browse/profile-parts";
import { ContactPanel, HeldMark } from "@/app/browse/profile-contact-panel";
import type { ProfileData } from "@/app/browse/profile-redesign";

export function ProfileHero({
  props,
  listed,
  gate,
  holdTip,
  onShortlistClick,
  onVerifyMobile,
}: {
  props: ProfileData;
  listed: boolean;
  gate: boolean;
  holdTip: string;
  onShortlistClick: () => void;
  onVerifyMobile: () => void;
}) {
  return (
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
                      <button type="button" className="pv-identity-btn" onClick={() => onVerifyMobile()}>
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
  );
}

export function ProfileMediaColumn({
  props,
  visiblePhotos,
  holdTip,
  locked,
  lockHref,
  lockCta,
  lockMessage,
  spark,
  onOpenPhoto,
  onOpenVideo,
}: {
  props: ProfileData;
  visiblePhotos: string[];
  holdTip: string;
  locked: boolean;
  lockHref: string;
  lockCta: string;
  lockMessage: string;
  spark: ReactNode;
  onOpenPhoto: (index: number) => void;
  onOpenVideo: (index: number) => void;
}) {
  return (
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
            <button key={src + i} type="button" className="pv-frame" onClick={() => onOpenPhoto(i)} aria-label={`Enlarge photo ${i + 1}`}>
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
          <button key={src} type="button" className="pv-frame is-video" onClick={() => onOpenVideo(i)} aria-label={`Play video ${i + 1}`}>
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
  );
}

export function ProfileOverlays({
  props,
  visiblePhotos,
  mobileOpen,
  setMobileOpen,
  lightbox,
  setLightbox,
  videoOpen,
  setVideoOpen,
}: {
  props: ProfileData;
  visiblePhotos: string[];
  mobileOpen: boolean;
  setMobileOpen: Dispatch<SetStateAction<boolean>>;
  lightbox: number | null;
  setLightbox: Dispatch<SetStateAction<number | null>>;
  videoOpen: number | null;
  setVideoOpen: Dispatch<SetStateAction<number | null>>;
}) {
  const router = useRouter();
  const mounted = useMounted();
  return (
    <>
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
    </>
  );
}
