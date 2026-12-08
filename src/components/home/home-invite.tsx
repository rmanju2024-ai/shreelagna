import Link from "next/link";
import { GoogleSignIn } from "@/app/login/google-button";
import { BrandMotto } from "@/components/brand-motto";
import { HomeProfilesBoard } from "@/components/home/home-profiles-board";
import { ProposalScene } from "@/components/proposal-scene";
import { getAuth } from "@/lib/auth/session";
import { SITE_PROMISE } from "@/lib/brand";

export function HomeInviteFallback() {
  return (
    <div className="home-invite is-guest" aria-busy="true">
      <BrandMotto />
      <h1 className="home-landing-title">Find a marriage match</h1>
      <p className="home-invite-line">{SITE_PROMISE}</p>
      <p className="home-invite-line is-soft">Loading your place…</p>
    </div>
  );
}

export async function HomeInvite({ pick = false }: { pick?: boolean }) {
  const { user } = await getAuth();
  if (user) {
    return (
      <div className="home-invite">
        <HomeProfilesBoard pick={pick} />
      </div>
    );
  }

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
