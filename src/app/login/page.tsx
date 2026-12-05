import { InnerShell as PageShell } from "@/components/chrome-layout";
import { GoogleSignIn } from "./google-button";
import { getAuth } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/safe-next";
import { KalyanBanner } from "@/components/home/kalyan-banner";
import { BrandMotto } from "@/components/brand-motto";
import { ProposalScene } from "@/components/proposal-scene";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const dest = safeNextPath(next);
  const { user } = await getAuth();
  if (user && !error) redirect(dest);

  return (
    <PageShell bleed>
      <div className="login-genz grid min-h-0 flex-1 lg:grid-cols-2">
        <section className="login-genz-visual home-split-art relative overflow-hidden" aria-hidden>
          <KalyanBanner intensity="hero" presentation="complete" veil={false} />
        </section>
        <section className="login-genz-action home-split-copy relative flex flex-col justify-center">
          <div className="home-invite is-guest">
            <ProposalScene />
            <BrandMotto />
            <h2 className="font-[family-name:var(--font-display)] text-2xl">Sign in</h2>
            <p className="text-sm leading-relaxed text-[var(--muted)]">Use the Google account you registered with.</p>
            {error ? (
              <p className="rounded-md border border-red-200 bg-white px-3 py-2 text-sm text-red-800">
                {error === "config"
                  ? "Sign-in is not ready on this site yet. Please try again shortly."
                  : error === "google"
                    ? "Google could not be opened. Please try Continue with Google again."
                    : "Sign-in did not finish. Please try Google again."}
              </p>
            ) : null}
            <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" next={dest} />
          </div>
        </section>
      </div>
    </PageShell>
  );
}
