import { getAuth } from "@/lib/auth/session";
import { pageInner } from "@/components/site-chrome";
import { TrustPromisePanel } from "@/components/trust-promise";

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
