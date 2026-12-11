import { pageInner } from "@/components/site-chrome";
import { TrustPromisePanel } from "@/components/trust-promise";

/** Closing Home section — safety promise for every visitor. */
export function HomeTrustBand() {
  return (
    <section className="home-trust-band home-defer" aria-label="Why families trust Marriage Connect">
      <div className={pageInner}>
        <TrustPromisePanel />
      </div>
    </section>
  );
}
