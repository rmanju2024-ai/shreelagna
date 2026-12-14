import { HouseCrest } from "@/components/house-crest";

/** Member Help wait — same in-app shell as Account, not the public homepage. */
export default function HelpLoading() {
  return (
    <div className="account-hub sx-stage account-hub-loading" aria-busy="true" aria-live="polite">
      <section className="account-opening" role="status">
        <span className="account-opening-crest" aria-hidden>
          <HouseCrest />
        </span>
        <p className="account-opening-kicker">Help</p>
        <h1>Opening About &amp; Help</h1>
        <p>Loading support…</p>
        <div className="account-opening-bar" aria-hidden>
          <i />
        </div>
      </section>
    </div>
  );
}
