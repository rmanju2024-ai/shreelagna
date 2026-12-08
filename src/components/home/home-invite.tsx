import Link from "next/link";
import { Suspense } from "react";
import { GoogleSignIn } from "@/app/login/google-button";
import { BrandMotto } from "@/components/brand-motto";
import { HomeProfilesBoard } from "@/components/home/home-profiles-board";
import { HouseCrest } from "@/components/house-crest";
import { ProposalScene } from "@/components/proposal-scene";
import { getAuth } from "@/lib/auth/session";
import { SITE_PROMISE } from "@/lib/brand";

/** Guest hero — usable immediately (also the outer Suspense fallback). */
export function GuestHomeInvite() {
  return (
    <div className="home-invite is-guest">
      <BrandMotto />
      <h1 className="home-landing-title">Find a marriage match</h1>
      <p className="home-invite-line">{SITE_PROMISE}</p>
      <p className="home-invite-line is-soft">
        Create a profile for yourself or a family member, with their consent.
      </p>
      <div className="home-invite-actions">
        <GoogleSignIn label="Continue with Google" mark="google" />
      </div>
      <ul className="home-landing-trust" aria-label="Privacy and verification">
        <li>
          <Link href="/#quick-search">Quick search</Link>
        </li>
        <li>
          <Link href="/privacy">Photo visibility controls</Link>
        </li>
        <li>
          <Link href="/verification">Identity review</Link>
        </li>
      </ul>
      <ProposalScene decorative />
    </div>
  );
}

/** Outer fallback while session resolves — keep the real guest CTA, not a dead “Loading…” line. */
export function HomeInviteFallback() {
  return <GuestHomeInvite />;
}

/** Inner fallback while signed-in profile cards load. */
export function HomeMemberFallback() {
  return (
    <div className="home-invite is-opening" aria-busy="true" role="status">
      <span className="home-opening-crest" aria-hidden>
        <HouseCrest />
      </span>
      <p className="home-opening-kicker">Welcome back</p>
      <h1 className="home-landing-title">Opening your home</h1>
      <p className="home-invite-line is-soft">Loading your profiles…</p>
      <div className="home-opening-bar" aria-hidden>
        <i />
      </div>
    </div>
  );
}

export async function HomeInvite({ pick = false }: { pick?: boolean }) {
  const { user } = await getAuth();
  if (user) {
    return (
      <div className="home-invite">
        <Suspense fallback={<HomeMemberFallback />}>
          <HomeProfilesBoard pick={pick} />
        </Suspense>
      </div>
    );
  }

  return <GuestHomeInvite />;
}
