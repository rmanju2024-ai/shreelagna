import { getAuth } from "@/lib/auth/session";
import { pageInner } from "@/components/site-chrome";
import { TrustPromisePanel } from "@/components/trust-promise";

/** Pre-sign-in trust gallery — parchment editorial wrap around the shared panel. */
export async function HomeTrustBand() {
  const { user } = await getAuth();
  if (user) return null;

  return (
    <section className="home-trust-band home-defer" aria-label="Why families trust Marriage Connect">
      <div className={pageInner}>
        <TrustPromisePanel />
      </div>
    </section>
  );
}
