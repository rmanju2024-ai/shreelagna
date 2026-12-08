import { HouseCrest } from "@/components/house-crest";

/** One Account wait — no skeleton card grid. */
export default function AccountLoading() {
  return (
    <div className="account-hub sx-stage account-hub-loading" aria-busy="true" aria-live="polite">
      <section className="account-opening" role="status">
        <span className="account-opening-crest" aria-hidden>
          <HouseCrest />
        </span>
        <p className="account-opening-kicker">Account</p>
        <h1>Opening your hub</h1>
        <p>Loading profile and membership details…</p>
        <div className="account-opening-bar" aria-hidden>
          <i />
        </div>
      </section>
    </div>
  );
}
