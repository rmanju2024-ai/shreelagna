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

/** Shared parchment panel for Home (guest) and About. */
export function TrustPromisePanel() {
  return (
    <div className="trust-promise">
      <div className="trust-promise-intro">
        <p className="trust-promise-kicker">Why families trust us</p>
        <h2 className="trust-promise-title font-[family-name:var(--font-display)]">
          Safety is given high priority
        </h2>
        <p className="trust-promise-note">
          A careful house for marriage — verified, reviewed, and private until both sides are ready.
        </p>
      </div>
      <ul className="trust-promise-list">
        {POINTS.map((point) => (
          <li key={point.title}>
            <span className="trust-promise-mark" aria-hidden>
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
  );
}
