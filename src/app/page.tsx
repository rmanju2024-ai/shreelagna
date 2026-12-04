import Link from "next/link";
import { Suspense } from "react";
import { GoogleSignIn } from "@/app/login/google-button";
import { KalyanBanner } from "@/components/home/kalyan-banner";
import { HomeProfilesBoard } from "@/components/home/home-profiles-board";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { pageInner } from "@/components/site-chrome";
import { getAuth } from "@/lib/auth/session";
import { BrandMotto } from "@/components/brand-motto";
import { ProposalScene } from "@/components/proposal-scene";
import { btnHeroGhost } from "@/lib/ui/classes";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ pick?: string }>;
}) {
  const { pick } = await searchParams;
  const { user } = await getAuth();

  return (
    <PageShell bleed>
      <section className="home-split">
        <div className="home-split-art">
          <KalyanBanner intensity="hero" />
        </div>
        <div className="home-split-copy">
          <div className={`home-invite${user ? "" : " is-guest"}`}>
            {user ? (
              <Suspense fallback={<p className="home-invite-line">Opening your profiles…</p>}>
                <HomeProfilesBoard pick={pick === "1"} />
              </Suspense>
            ) : (
              <>
                <ProposalScene />
                <BrandMotto as="h1" />
                <div className="home-invite-actions">
                  <GoogleSignIn label="Continue with Gmail" tone="ivory" />
                </div>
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
              ["03", "Send interest", "Reach out first. Chat when both agree."],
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
            <Link href="/about" className={btnHeroGhost}>About us</Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
