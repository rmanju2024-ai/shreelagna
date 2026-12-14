import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { HomeBannerArtwork } from "@/components/home/home-banner-artwork";
import { HomeGuestSearch } from "@/components/home/home-guest-search";
import { HomeInvite, HomeInviteFallback } from "@/components/home/home-invite";
import { HomeTrustBand } from "@/components/home/home-trust-band";
import { InnerShell as PageShell } from "@/components/chrome-layout";
import { pageInner } from "@/components/site-chrome";
import { SITE_BRAND } from "@/lib/brand";
import { GoogleSignIn } from "@/app/login/google-button";
import { getAuth, ensureAppUser } from "@/lib/auth/session";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { isPublicProfileStatus } from "@/lib/profile/visibility";
import { btnHeroGhost } from "@/lib/ui/classes";

export const metadata: Metadata = {
  title: { absolute: `Indian Matrimony for Individuals & Families | ${SITE_BRAND}` },
  description:
    "Find a marriage match for yourself or a family member on MarriageConnect.in. Discover profiles, control who sees your photos, and connect through mutual interest.",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const pick = params.pick === "1" || (Array.isArray(params.pick) && params.pick[0] === "1");
  const deleted = params.deleted === "1" || (Array.isArray(params.deleted) && params.deleted[0] === "1");
  const usingRaw = Array.isArray(params.using) ? params.using[0] : params.using;
  const using = typeof usingRaw === "string" && usingRaw.trim() ? usingRaw.trim() : "";

  return (
    <PageShell bleed>
      {deleted ? (
        <p className="mx-auto mt-4 max-w-xl rounded-xl border border-emerald-200 bg-white px-4 py-3 text-center text-sm font-medium text-emerald-900" role="status">
          Profile is deleted.
          {using ? (
            <>
              {" "}
              You are now using <strong>{using}</strong>.
            </>
          ) : null}
        </p>
      ) : null}
      <section className="home-split home-landing">
        <div className="home-split-art banner-art-frame">
          <HomeBannerArtwork />
        </div>
        <div className="home-split-copy">
          <Suspense fallback={<HomeInviteFallback />}>
            <HomeInvite pick={pick} using={using} />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={null}>
        <HomeGuestSearchGate params={params} />
      </Suspense>

      <section className="home-values relative w-full home-defer">
        <div className={pageInner}>
          <div className="home-values-intro">
            <p>The house</p>
            <h2 className="font-[family-name:var(--font-display)]">What we keep.</h2>
          </div>
          <ul className="home-value-row">
            {[
              ["01",               "Values", "The warmth of a well-raised home.", "is-sanskar"],
                            ["02", "Trust", "Your story stays in kind hands.", "is-vishwas"],
                            ["03", "Bond", "A bond both families can bless.", "is-sambandh"],
            ].map(([n, title, text, tone]) => (
              <li key={title} className={`home-value-card ${tone}`}>
                <span className="home-value-count">{n}</span>
                <p className="font-[family-name:var(--font-display)] text-2xl">{title}</p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Suspense fallback={null}>
        <HomeStepsGate />
      </Suspense>

      <HomeTrustBand />

      <section className="home-final home-defer">
        <div className={pageInner}>
          <h2 className="font-[family-name:var(--font-display)]">Begin when you are ready</h2>
          <p>A simple, careful start.</p>
          <div className="home-welcome-buttons">
            <Suspense fallback={null}>
              <HomeFinalSignIn />
            </Suspense>
            <Link href="/about" className={btnHeroGhost}>
              About us
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

async function HomeStepsGate() {
  const { supabase, user } = await getAuth();
  if (supabase && user) {
    try {
      const me = await ensureAppUser(supabase, user);
      if (me) {
        const own = await listOwnProfiles(supabase, me.id);
        if (own.some((row) => isPublicProfileStatus(row.status))) return null;
      }
    } catch {
      // Fall through and show the steps.
    }
  }
  return (
    <section className="home-steps home-defer">
      <div className={pageInner}>
        <h2 className="font-[family-name:var(--font-display)]">Begin in three steps</h2>
        <ol>
          {[
            ["01", "Share your story", "A few photos, and a little about you.", "is-share"],
            ["02", "Find a match", "Values, community, and Kundali.", "is-find"],
            ["03", "Send interest", "Reach out first. With a plan, you can chat right away.", "is-send"],
          ].map(([n, title, text, tone]) => (
            <li key={n} className={tone}>
              <b>{n}</b>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

async function HomeFinalSignIn() {
  const { user } = await getAuth();
  if (user) return null;
  return <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" />;
}

async function HomeGuestSearchGate({
  params,
}: {
  params: Record<string, string | string[] | undefined>;
}) {
  const { user } = await getAuth();
  if (user) return null;
  return <HomeGuestSearch params={params} />;
}
