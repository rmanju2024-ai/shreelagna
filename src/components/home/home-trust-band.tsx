import { getAuth } from "@/lib/auth/session";
import { pageInner } from "@/components/site-chrome";

const POINTS = [
  {
    mark: "I",
    title: "Mobile verified",
    text: "Serious listings confirm a mobile number.",
  },
  {
    mark: "II",
    title: "Staff reviewed",
    text: "Completed profiles go In review before Live.",
  },
  {
    mark: "III",
    title: "Private by default",
    text: "Photos and contact stay hidden until you choose.",
  },
  {
    mark: "IV",
    title: "Safety first",
    text: "Review, privacy, and reporting before chat opens wide.",
  },
] as const;

/** Pre-sign-in trust gallery — parchment editorial, not the dark final CTA. */
export async function HomeTrustBand() {
  const { user } = await getAuth();
  if (user) return null;

  return (
    <section className="home-trust-band home-defer" aria-label="Why families trust Marriage Connect">
      <div className={`${pageInner} home-trust-band-shell`}>
        <div className="home-trust-band-intro">
          <p className="home-trust-band-kicker">Why families trust us</p>
          <h2 className="home-trust-band-title font-[family-name:var(--font-display)]">
            Safety is given high priority
          </h2>
          <p className="home-trust-band-note">
            A careful house for marriage — verified, reviewed, and private until both sides are ready.
          </p>
        </div>
        <ul className="home-trust-band-list">
          {POINTS.map((point) => (
            <li key={point.title}>
              <span className="home-trust-band-mark" aria-hidden>
                {point.mark}
              </span>
              <div>
                <strong>{point.title}</strong>
                <span>{point.text}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
