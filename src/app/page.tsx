import type { Metadata } from "next";
import Link from "next/link";
import { GoogleSignIn } from "@/app/login/google-button";
import { HomeBannerArtwork } from "@/components/home/kalyan-banner";
import { HomeProfilesBoard } from "@/components/home/home-profiles-board";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { pageInner } from "@/components/site-chrome";
import { getAuth } from "@/lib/auth/session";
import { SITE_BRAND, SITE_PROMISE } from "@/lib/brand";
import { BrandMotto } from "@/components/brand-motto";
import { ProposalScene } from "@/components/proposal-scene";
import { btnHeroGhost } from "@/lib/ui/classes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: `Indian Matrimony for Individuals & Families | ${SITE_BRAND}` },
  description: "Find a marriage match for yourself or a family member on MarriageConnect.in. Discover profiles, control who sees your photos, and connect through mutual interest.",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ pick?: string }>;
}) {
  const { pick } = await searchParams;
  const { user } = await getAuth();

  return (
    <PageShell bleed>
      <section className="home-split home-landing">
        <div className="home-split-art">
          <HomeBannerArtwork />
        </div>
        <div className="home-split-copy">
          <div className={`home-invite${user ? "" : " is-guest"}`}>
            {user ? (
              <HomeProfilesBoard pick={pick === "1"} />
            ) : (
              <>
                <BrandMotto />
                <h1 className="home-landing-title">Find a marriage match</h1>
                <p className="home-invite-line">{SITE_PROMISE}</p>
                <p className="home-invite-line is-soft">Create a profile for yourself or a family member, with their consent.</p>
                <div className="home-invite-actions">
                  <GoogleSignIn label="Continue with Google" mark="google" />
                </div>
                <ul className="home-landing-trust" aria-label="Privacy and verification">
                  <li><Link href="/privacy">Photo visibility controls</Link></li>
                  <li><Link href="/verification">Identity review</Link></li>
                </ul>
                <ProposalScene decorative />
              </>
            )}
          </div>
        </div>
      </section>

      <section className="home-values relative w-full">
        <div className={`${pageInner} home-values-intro`}>
          <p>The house</p>
          <h2 className="font-[family-name:var(--font-display)]">What we keep.</h2>
        </div>
        <ul className={`${pageInner} home-value-row`}>
          {[
            ["01", "Sanskar", "The warmth of a well-raised home."],
            ["02", "Vishwas", "Your story stays in kind hands."],
            ["03", "Sambandh", "A bond both families can bless."],
          ].map(([n, title, text]) => (
            <li key={title} className="home-value-card">
              <span className="home-value-count">{n}</span>
              <p className="font-[family-name:var(--font-display)] text-2xl">{title}</p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-steps">
        <div className={pageInner}>
          <h2 className="font-[family-name:var(--font-display)]">Begin in three steps</h2>
          <ol>
            {[
              ["01", "Share your story", "A few photos, and a little about you."],
              ["02", "Find a match", "Values, community, and Kundali."],
              ["03", "Send interest", "Reach out first. With a plan, you can chat right away."],
            ].map(([n, title, text]) => (
              <li key={n}>
                <b>{n}</b>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="home-final">
        <div className={pageInner}>
          <h2 className="font-[family-name:var(--font-display)]">Begin when you are ready</h2>
          <p>A simple, careful start.</p>
          <div className="home-welcome-buttons">
            {!user ? <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" /> : null}
            <Link href="/about" className={btnHeroGhost}>About us</Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
