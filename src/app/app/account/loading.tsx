import { HouseCrest } from "@/components/house-crest";

/** Route wait for Account — avoid a blank main while hub queries finish. */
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
      <div className="account-hub-board is-skeleton" aria-hidden>
        {["My journey", "Privacy & safety", "Membership & help"].map((title) => (
          <section key={title} className="account-hub-panel">
            <header className="account-hub-panel-head">
              <p className="account-hub-section-kicker">Loading</p>
              <h2>{title}</h2>
            </header>
            <ul className="account-hub-list">
              <li className="account-skel-row" />
              <li className="account-skel-row" />
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
