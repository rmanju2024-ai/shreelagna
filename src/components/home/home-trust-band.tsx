import { getAuth } from "@/lib/auth/session";
import { pageInner } from "@/components/site-chrome";

const POINTS = [
  {
    title: "Mobile verified",
    text: "Serious listings confirm a mobile number.",
  },
  {
    title: "Staff reviewed",
    text: "Completed profiles go In review before Live.",
  },
  {
    title: "Private by default",
    text: "Photos and contact stay hidden until you choose.",
  },
  {
    title: "Safety first",
    text: "Review, privacy, and reporting before chat opens wide.",
  },
] as const;

/** Pre-sign-in trust strip — jewel tone, no card clutter. */
export async function HomeTrustBand() {
  const { user } = await getAuth();
  if (user) return null;

  return (
    <section className="home-trust-band home-defer" aria-label="Why families trust Marriage Connect">
      <div className={`${pageInner} home-trust-band-inner`}>
        <p className="home-trust-band-kicker">Why families trust us</p>
        <h2 className="home-trust-band-title font-[family-name:var(--font-display)]">
          Safety is given high priority
        </h2>
        <i className="home-trust-band-rule" aria-hidden />
        <ul className="home-trust-band-list">
          {POINTS.map((point) => (
            <li key={point.title}>
              <span className="home-trust-band-mark" aria-hidden>
                ✦
              </span>
              <strong>{point.title}</strong>
              <span>{point.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
